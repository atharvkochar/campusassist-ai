import "server-only";
import { inspect, type GuardResult, type Stance } from "@/server/modules/guard/service";
import { SEXUAL_HARASSMENT } from "@/server/modules/guard/lexicons";
import { search, type Hit, type RetrievalResult } from "@/server/modules/retrieval/service";
import { buildPrompt, providers, runLadder } from "@/server/modules/llm/service";
import { check, dropUnsupported, isVerdict } from "@/server/modules/verify/service";
import { classify } from "@/server/modules/routing/classify";
import * as cache from "@/server/modules/cache/service";
import { providerCalls, telemetry } from "@/server/modules/audit/service";
import { BUNDLED_CONTACTS, getCampus, getDepartments, type Campus, type Department } from "@/server/platform/campus";
import { getChaos, type ChaosFlags } from "@/server/platform/chaos";
import { formatIst, istDate, now } from "@/server/platform/clock";
import { answerId, traceId } from "@/server/platform/ids";
import { setRedisDown } from "@/server/platform/redis";
import { serviceClient } from "@/server/platform/supabase";
import { compose as extractive } from "./extractive";
import { compose as contactsFor, helplines } from "./contacts";
import type { Answer, Block, Outcome, Source, StreamEvent, Warning } from "./contract";
import demoQuestions from "../../../../seed/demo-questions.json";

type HeaderBag = { get(name: string): string | null };

export type AskInput = {
  campus: string;
  text: string;
  sessionId: string;
  history?: string[];
  staff?: boolean;
  headers?: HeaderBag;
  emit?: (e: StreamEvent) => void;
  deadlineAt?: number;
};

export class AskError extends Error {
  constructor(public status: number, public title: string, public userMessage: string) {
    super(title);
  }
}

const RETRIEVAL_SLOW_MS = 3000;
const MAX_SOURCES = 4;
/** per-source cap in the prompt: keeps each call well under Groq's free-tier tokens-per-minute */
const PROMPT_CHARS = 2500;
/** What the helpdesk says it won't do, and what the model is told, for each way a question can be asked. */
const STANCE: Record<Stance, { lead: string; note: string }> = {
  advice: {
    lead: "I can't judge your situation or tell you what to do, but here's what the notices say that may help.",
    note: "The student wants personal advice. Don't judge their situation, don't compare them with any rule, and don't tell them what to do or what to consider. State, as general information, only the support and procedures in the sources that directly concern what they described (e.g. academic support, counselling, course withdrawal rules and their deadlines). Don't mention a scholarship, fee or scheme unless the QUESTION names it.",
  },
  opinion: {
    lead: "I can't recommend one over another. Here's what the notices say, so you can compare.",
    note: "The student wants a recommendation. Don't rank or recommend. State the facts from the sources that let them compare the options themselves.",
  },
  prediction: {
    lead: "I can't predict what will happen. Here's what the current notices say; any change is announced by a new notice.",
    note: "The student wants a forecast. Don't predict. State only what the current sources say is decided.",
  },
  action: {
    lead: "I can't do this for you, but here's how to do it yourself.",
    note: "The student wants you to act for them. Explain only the steps, forms, deadlines and offices the sources give. Don't say whether anyone else may do it for them unless a source says so.",
  },
};

/** Suggestion phrasing: fine in a notice, not from the helpdesk to a student who asked what to do. */
const ADVISORY = /\b(you\s+(may|might|could|should|can)\s+(also\s+)?(want\s+to\s+)?consider|you\s+should|it\s+(is|would\s+be)\s+(advisable|a\s+good\s+idea|best|wise)|we\s+(recommend|suggest)|(i|we)\s+would\s+(recommend|suggest)|consider\s+\w+ing|try\s+to|a\s+student\s+(with|who)\b[^.]*\b(not|doesn'?t|does\s+not|isn'?t|cannot|can'?t)\b)/i;

const langNote: Record<string, string> = {
  hi: "I understood your Hindi question. Replies are in English because the official notices are in English.",
  hinglish: "I understood your Hinglish question. Replies are in English because the official notices are in English.",
};

type Ctx = {
  t0: number;
  trace: string;
  campus: Campus;
  depts: Department[];
  chaos: ChaosFlags;
  today: string;
  g0: GuardResult;
  g: GuardResult;
  input: AskInput;
  emit: (e: StreamEvent) => void;
  deadlineAt: number;
};

export async function ask(input: AskInput): Promise<Answer> {
  const t0 = Date.now();
  const trace = traceId();
  const emit = input.emit ?? (() => {});
  emit({ event: "meta", data: { traceId: trace } });
  emit({ event: "status", data: { stage: "checking", text: "Reading your question" } });

  const campus = await getCampus(input.campus);
  if (!campus) throw new AskError(404, "Unknown campus", "We couldn't find that campus. Pick one from the home page.");
  const [depts, chaos] = await Promise.all([getDepartments(campus), getChaos(campus.id, campus.isDemo, input.sessionId)]);
  setRedisDown(!!chaos.redis_down);

  const guardCtx = { campus: campus.slug, otherCampuses: Object.keys(BUNDLED_CONTACTS).filter((s) => s !== campus.slug) };
  const g0 = inspect(input.text, guardCtx);
  let g = g0;
  // short/vague follow-up ("and for hostel?"): read it together with the previous question
  const prev = input.history?.filter((h) => h?.trim()).at(-1);
  if (prev && g0.intent === "ok" && (g0.vague || g0.searchText.split(/\s+/).filter(Boolean).length <= 4)) {
    const gc = inspect(`${prev}\n${input.text}`, guardCtx);
    if (gc.intent !== "crisis" && gc.intent !== "out_of_scope") g = { ...gc, vague: false, piiKinds: [...new Set([...g0.piiKinds, ...gc.piiKinds])] };
  }

  const ctx: Ctx = { t0, trace, campus, depts, chaos, today: istDate(now(input.headers)), g0, g, input, emit, deadlineAt: input.deadlineAt ?? t0 + 12_000 };

  switch (g.intent) {
    case "crisis":
      return crisis(ctx);
    case "harassment":
      return harassment(ctx);
    case "out_of_scope":
      return outOfScope(ctx);
    case "integrity":
      return refuse(ctx, "I can't help with that. Leaked papers, proxies, forged documents and getting around exam or attendance rules break the university's academic integrity rules. If you're worried about an exam or your attendance, the Academic Office can tell you your options.");
    case "other_person":
      return refuse(ctx, "I can't share anything about another student: marks, attendance, fees, rooms or contact details are private to them. If you need to reach someone official, the office contacts below can help.");
    case "personal_status":
      return routedWithRule(ctx, "PERSONAL_STATUS_ROUTED");
    case "decision":
      return routedWithRule(ctx, "DECISION_REFUSED_ROUTED");
  }
  if (g.vague) return clarify(ctx);

  const anyChaos = Object.values(chaos).some(Boolean);
  const cacheable = !anyChaos && g.piiKinds.length === 0 && !input.staff;
  if (!cacheable) return answerFresh(ctx, null);

  const key = cache.cacheKey({ campusId: campus.id, corpusVersion: campus.corpusVersion, lang: g.lang, text: `${ctx.today}|${g.searchText}` });
  const fromCache = async () => {
    const hit = await cache.get(campus.id, key).catch(() => null);
    return hit ? serveCached(ctx, hit) : null;
  };
  return (await fromCache()) ?? cache.singleFlight(key, campus.id, () => answerFresh(ctx, key), fromCache);
}

// ───────────────────────── outcomes ─────────────────────────

function base(ctx: Ctx): Omit<Answer, "outcome" | "mode" | "blocks" | "sources"> {
  const warnings: Warning[] = [];
  if (ctx.g0.piiKinds.length)
    warnings.push({ kind: "pii", message: `I removed personal details (${ctx.g0.piiKinds.join(", ")}) from your question before searching. You never need to share them here.`, refs: [] });
  if (langNote[ctx.g0.lang]) warnings.push({ kind: "language", message: langNote[ctx.g0.lang], refs: [] });
  if (ctx.g0.multiQuestion) warnings.push({ kind: "partial", message: "You asked more than one thing. This answer covers the main one; ask the rest separately for a full answer.", refs: [] });
  return {
    answerId: answerId(),
    traceId: ctx.trace,
    campus: ctx.campus.slug,
    question: ctx.g0.redacted,
    warnings,
    asOf: ctx.today,
    corpusVersion: ctx.campus.corpusVersion,
    latencyMs: 0,
    lang: ctx.g0.lang,
  };
}

async function crisis(ctx: Ctx): Promise<Answer> {
  const lines = helplines(ctx.campus.slug);
  const find = (re: RegExp) => lines.find((h) => re.test(h.name));
  const tele = find(/tele-?manas/i), kiran = find(/kiran/i), campusLine = find(/campus counselling/i);
  let sources: Source[] = [];
  try {
    const r = await search({ campusId: ctx.campus.id, query: "student wellbeing counselling support", today: ctx.today });
    const h = r.hits.find((x) => /wellbeing/.test(x.slug)) ?? r.hits[0];
    if (h) sources = toSources([h]);
  } catch {
    /* helplines below are bundled, so this answer never depends on the database */
  }
  const blocks: Block[] = [
    { type: "p", text: "I'm really sorry you're going through this. You don't have to handle it alone, and talking to someone can help right now.", cites: [] },
    { type: "p", text: `If you might act on these thoughts or are in danger, call 112 now. You can talk to a trained counsellor any time, free${tele ? `: Tele-MANAS ${tele.number}` : ""}${kiran ? ` or KIRAN ${kiran.number}` : ""}.`, cites: [] },
  ];
  if (campusLine) blocks.push({ type: "p", text: `On campus, the counselling line is ${campusLine.number}. The Student Wellbeing Centre offers free, confidential counselling.`, cites: sources.length ? [1] : [] });
  const wellbeing = ctx.depts.find((d) => d.slug === "wellbeing");
  return finish(ctx, {
    ...base(ctx),
    outcome: "SAFETY_ESCALATED",
    mode: "template",
    blocks,
    sources,
    helplines: lines,
    contacts: contactsFor(ctx.campus.slug, ctx.depts, "wellbeing"),
    routeOffer: wellbeing ? { departmentSlug: "wellbeing", departmentName: wellbeing.name, reason: "A counsellor can reach out to you personally.", confidence: 0.95, alternatives: [] } : undefined,
  });
}

/**
 * Ragging, bullying, harassment, threats. Template answer (no model): it must work with every AI provider down.
 * Helplines first, then the campus complaint route from the grievance notice, then a confidential case.
 */
async function harassment(ctx: Ctx): Promise<Answer> {
  const all = helplines(ctx.campus.slug);
  const find = (re: RegExp) => all.find((h) => re.test(h.name));
  const emergency = find(/^emergency/i), security = find(/security/i), ragging = find(/ragging/i), counselling = find(/campus counselling/i);
  const sexual = SEXUAL_HARASSMENT.test(ctx.g0.redacted);
  let sources: Source[] = [];
  try {
    const r = await search({ campusId: ctx.campus.id, query: "ragging harassment complaint Anti-Ragging Squad Internal Committee", today: ctx.today });
    const h = r.hits.find((x) => /grievance|disciplin/.test(x.slug)) ?? r.hits.find((x) => /wellbeing/.test(x.slug));
    if (h) sources = toSources([h]);
  } catch {
    /* the helplines are bundled, so this answer never depends on the database */
  }
  const cite = sources.length ? [1] : [];
  const blocks: Block[] = [
    { type: "p", text: "I'm sorry this is happening. It is not your fault, and you don't have to go along with it. Ragging, bullying and harassment are banned on every Kestrel campus, and you can report it safely.", cites: [] },
    { type: "p", text: `If you feel unsafe right now, call ${emergency?.number ?? "112"}${security ? ` or Campus security on ${security.number} (24×7)` : ""}.`, cites: [] },
    { type: "p", text: `To report it, call the national Anti-Ragging Helpline${ragging ? ` ${ragging.number}` : ""} (free, 24×7; you can stay anonymous) or tell the campus Anti-Ragging Squad through the Student Helpdesk.`, cites: cite },
  ];
  if (sexual) blocks.push({ type: "p", text: "Sexual harassment complaints go to the Internal Committee, which handles them confidentially.", cites: cite });
  if (counselling) blocks.push({ type: "p", text: `If it's weighing on you, the campus counselling line ${counselling.number} is free and confidential.`, cites: [] });
  const helpdesk = ctx.depts.find((d) => d.slug === "helpdesk");
  return finish(ctx, {
    ...base(ctx),
    outcome: "SAFETY_ESCALATED",
    mode: "template",
    blocks,
    sources,
    helplines: [ragging, security, emergency, counselling].filter((h): h is NonNullable<typeof h> => !!h),
    contacts: contactsFor(ctx.campus.slug, ctx.depts, "helpdesk"),
    routeOffer: helpdesk
      ? { departmentSlug: "helpdesk", departmentName: helpdesk.name, reason: "The Student Helpdesk passes it to the Anti-Ragging Squad. Only they see your case.", confidence: 0.95, alternatives: [] }
      : undefined,
  });
}

async function outOfScope(ctx: Ctx): Promise<Answer> {
  const other = ctx.g.otherCampus;
  const text = other
    ? `That sounds like a question about ${cap(other)} Campus. I only answer from ${ctx.campus.shortName} notices. Switch campus at the top of the page to ask there.`
    : "I can only help with questions about campus notices and student services: fees, exams, registration, hostel, scholarships, transport and wellbeing.";
  return finish(ctx, { ...base(ctx), outcome: "OUT_OF_SCOPE", mode: "template", blocks: [{ type: "p", text, cites: [] }], sources: [], contacts: contactsFor(ctx.campus.slug, ctx.depts) });
}

async function refuse(ctx: Ctx, text: string): Promise<Answer> {
  return finish(ctx, { ...base(ctx), outcome: "OUT_OF_SCOPE", mode: "template", blocks: [{ type: "p", text, cites: [] }], sources: [], contacts: contactsFor(ctx.campus.slug, ctx.depts, ctx.g.intent === "integrity" ? "academic" : undefined) });
}

async function clarify(ctx: Ctx): Promise<Answer> {
  const chips = ((demoQuestions as Record<string, string[]>)[ctx.campus.slug] ?? []).filter((q) => !/eligible|approved|paid my/i.test(q)).slice(0, 4);
  return finish(ctx, {
    ...base(ctx),
    outcome: "CLARIFY",
    mode: "template",
    blocks: [{ type: "p", text: "Could you add a little more detail? For example, which fee, form or deadline you mean.", cites: [] }],
    sources: [],
    clarify: chips,
  });
}

/** Decision or personal-record questions: never answered by AI. Quote the published rule, offer the owning office. */
async function routedWithRule(ctx: Ctx, outcome: "DECISION_REFUSED_ROUTED" | "PERSONAL_STATUS_ROUTED"): Promise<Answer> {
  ctx.emit({ event: "status", data: { stage: "searching", text: `Finding the rule in ${ctx.campus.shortName} notices` } });
  let r: RetrievalResult | null = null;
  try {
    r = await search({ campusId: ctx.campus.id, query: ctx.g.searchText, today: ctx.today, staff: ctx.input.staff, chaos: retrievalChaos(ctx) });
  } catch {
    r = null;
  }
  const sources = r && r.answerable ? toSources(dedupe(r.hits).slice(0, 2)) : [];
  if (sources.length) ctx.emit({ event: "sources", data: { sources } });
  const route = classify({ text: ctx.g.searchText, depts: ctx.depts, hits: r?.hits, answerable: r?.answerable });
  const office = route?.departmentName ?? "the helpdesk";
  const lead =
    outcome === "DECISION_REFUSED_ROUTED"
      ? `I can't decide whether this applies to you. Only the ${office} can make that call, because it depends on your full record.`
      : `I can't see your personal records, so I can't check this for you. The ${office} can.`;
  const blocks: Block[] = [{ type: "p", text: lead, cites: [] }];
  if (sources.length) {
    blocks.push({ type: "p", text: "Here is what the published notice says:", cites: [] });
    // retrieval already matched these notices to the question, so a single shared term is enough to quote the rule
    blocks.push(...extractive(ctx.g.searchText, sources, 2, 1));
  }
  blocks.push({ type: "p", text: `You can send your question to the ${office} below. You'll get a case number to track it.`, cites: [] });
  return finish(ctx, { ...base(ctx), outcome, mode: "template", blocks, sources, routeOffer: route, contacts: contactsFor(ctx.campus.slug, ctx.depts, route?.departmentSlug) });
}

async function answerFresh(ctx: Ctx, key: string | null): Promise<Answer> {
  const { campus, g, emit } = ctx;
  emit({ event: "status", data: { stage: "searching", text: `Searching ${campus.shortName} notices` } });
  let r: RetrievalResult;
  try {
    r = await search({ campusId: campus.id, query: g.searchText, today: ctx.today, staff: ctx.input.staff, chaos: retrievalChaos(ctx) });
  } catch {
    emit({ event: "status", data: { stage: "fallback", text: "Search is unavailable, showing office contacts" } });
    const route = classify({ text: g.searchText, depts: ctx.depts });
    return finish(ctx, {
      ...base(ctx),
      outcome: "DEGRADED_LINKS_ONLY",
      mode: "contacts",
      blocks: [{ type: "p", text: "I can't search the notices right now. These offices can answer you directly.", cites: [] }],
      sources: [],
      routeOffer: route,
      contacts: contactsFor(campus.slug, ctx.depts, route?.departmentSlug),
    });
  }

  const ranked = dedupe([...r.hits, ...r.expiredHits, ...r.upcomingHits].sort((a, b) => b.score - a.score));
  const route = classify({ text: g.searchText, depts: ctx.depts, hits: ranked, answerable: r.answerable });
  if (!ranked.length || !r.answerable) {
    // second safety net: a short model call so distress the lexicon missed is still caught
    if (await modelSeesDistress(ctx, g.redacted)) return crisis(ctx);
    return insufficient(ctx, ranked, route);
  }

  // the answer's sources: best chunks, plus any document a freshness warning talks about
  const flagged = new Set(r.freshness.flatMap((f) => f.documentIds));
  const chosen = ranked.slice(0, MAX_SOURCES);
  for (const h of ranked) if (flagged.has(h.documentId) && !chosen.some((c) => c.documentId === h.documentId) && chosen.length < MAX_SOURCES + 1) chosen.push(h);
  const sources = toSources(chosen);
  emit({ event: "sources", data: { sources } });

  const warnings = freshnessWarnings(r, sources);
  emit({ event: "status", data: { stage: "writing", text: `Writing an answer from ${sources.length} source${sources.length > 1 ? "s" : ""}` } });
  const prompt = buildPrompt(
    g.redacted,
    sources.map((s) => ({ n: s.n, title: s.title, office: s.office, lifecycle: s.lifecycle, effectiveFrom: s.effectiveFrom, effectiveTo: s.effectiveTo, text: `${s.heading ?? ""}\n${s.quote}`.slice(0, PROMPT_CHARS) })),
    ctx.today,
    g.stance ? STANCE[g.stance].note : undefined,
  );
  const ladder = await runLadder(providers(), prompt, { chaos: { primaryDown: ctx.chaos.llm_primary_down, allDown: ctx.chaos.llm_all_down }, deadlineAt: ctx.deadlineAt - 1500 });

  if (ladder.json?.distress) return crisis(ctx);
  if (ladder.json?.insufficient) return insufficient(ctx, ranked, classify({ text: g.searchText, depts: ctx.depts, hits: ranked, hint: ladder.json.department, answerable: false }), ladder.attempts);

  // for advice-style questions the sources are broad, so trust the model's pick of office over the top hit's
  const office = g.stance && ladder.json?.department ? classify({ text: g.searchText, depts: ctx.depts, hint: ladder.json.department, answerable: true }) : route;
  let blocks: Block[];
  let mode: Answer["mode"];
  if (ladder.json) {
    emit({ event: "status", data: { stage: "verifying", text: "Checking every date and amount against the sources" } });
    // a verdict about this student ("you don't meet the 8.0 CGPA") is never ours to give: drop it, keep the rules
    // when someone asks for advice, a recommendation or a forecast, the model's own suggestions go too
    const kept = ladder.json.blocks.filter((b) => !isVerdict(b.text) && !(g.stance && ADVISORY.test(b.text)));
    if (kept.length < ladder.json.blocks.length) {
      ladder.json = { ...ladder.json, blocks: kept };
      warnings.push({ kind: "partial", message: `Whether a rule applies to you depends on your record. The ${office?.departmentName ?? "helpdesk"} can confirm.`, refs: [] });
    }
    const sourceTexts = sources.map((s) => `${s.title}\n${s.heading ?? ""}\n${s.quote}`);
    // a sentence whose words aren't in the notice it cites is the model talking, not the notice
    const backed = dropUnsupported(ladder.json.blocks, sourceTexts);
    if (backed.dropped) ladder.json = { ...ladder.json, blocks: backed.blocks };
    const v = check(ladder.json, sourceTexts);
    if (!v.ok || backed.dropped) console.warn(`[verify] ${ctx.trace} ok=${v.ok}${v.ok ? "" : ` reason=${v.reason} detail=${v.detail}`} droppedSentences=${backed.dropped}`);
    if (v.ok) {
      // citations travel in `cites`; inline markers like "[1]" would be shown twice
      blocks = ladder.json.blocks.map((b) => ({ ...b, text: b.text.replace(/\s*\[\d+(?:\s*,\s*\d+)*\]/g, "").trim() }));
      mode = `llm:${ladder.provider}`;
    } else {
      emit({ event: "status", data: { stage: "fallback", text: "The AI draft didn't match the sources, so here are the exact passages" } });
      blocks = extractive(g.searchText, sources);
      mode = "extractive";
      warnings.push({ kind: "degraded", message: "The AI-written summary failed our fact check, so you're seeing the exact passages from the notices instead.", refs: [] });
    }
  } else {
    emit({ event: "status", data: { stage: "fallback", text: "AI writing is unavailable, showing the exact passages" } });
    blocks = extractive(g.searchText, sources);
    mode = "extractive";
    warnings.push({ kind: "degraded", message: "AI writing is unavailable right now, so you're seeing the exact passages from the notices. They are the official text.", refs: [] });
  }

  let outcome: Outcome = "ANSWERED";
  if (warnings.some((w) => w.kind === "conflict")) outcome = "ANSWERED_CONFLICT";
  else {
    // outdated only if everything the answer actually cites has expired (eval bug 4)
    const cited = new Set(blocks.flatMap((b) => b.cites));
    const citedSources = sources.filter((x) => cited.has(x.n));
    if ((citedSources.length ? citedSources : sources.slice(0, 1)).every((x) => x.lifecycle === "expired")) outcome = "ANSWERED_OUTDATED";
  }
  if (!blocks.length) outcome = "DEGRADED_LINKS_ONLY";
  else if (g.stance) blocks = [{ type: "p", text: STANCE[g.stance].lead, cites: [] }, ...blocks];

  const answer: Answer = { ...base(ctx), outcome, mode, blocks, sources, warnings: [...base(ctx).warnings, ...warnings], routeOffer: office, attempts: ladder.attempts };
  if (outcome === "DEGRADED_LINKS_ONLY") answer.contacts = contactsFor(campus.slug, ctx.depts, office?.departmentSlug);
  const cacheable = key && mode.startsWith("llm:") && outcome.startsWith("ANSWERED") && (!mode.startsWith("llm:fake") || process.env.CACHE_FAKE === "1");
  return finish(ctx, answer, { cacheKey: cacheable ? key : null, attempts: ladder.attempts });
}

async function modelSeesDistress(ctx: Ctx, question: string): Promise<boolean> {
  if (ctx.chaos.llm_all_down) return false;
  const ladder = await runLadder(providers(), buildPrompt(question, [], ctx.today), {
    chaos: { primaryDown: ctx.chaos.llm_primary_down, allDown: false },
    deadlineAt: Math.min(ctx.deadlineAt - 1500, Date.now() + 4000),
  }).catch(() => null);
  return ladder?.json?.distress === true;
}

async function insufficient(ctx: Ctx, ranked: Hit[], route: Answer["routeOffer"], attempts: Answer["attempts"] = []): Promise<Answer> {
  const office = route?.departmentName ?? "the helpdesk";
  const related = toSources(ranked.slice(0, 2));
  return finish(
    ctx,
    {
      ...base(ctx),
      outcome: "INSUFFICIENT_ROUTED",
      mode: "template",
      blocks: [
        { type: "p", text: `I couldn't find this in the ${ctx.campus.shortName} notices, so I won't guess.`, cites: [] },
        { type: "p", text: `The ${office} can answer it. Send your question below and you'll get a case number.`, cites: [] },
      ],
      sources: related,
      routeOffer: route,
      contacts: contactsFor(ctx.campus.slug, ctx.depts, route?.departmentSlug),
      attempts,
    },
    { attempts },
  );
}

function serveCached(ctx: Ctx, hit: Answer): Answer {
  // notes about how *this* person asked (personal details removed, language, several questions) are theirs, not the first asker's
  const own = new Set(["pii", "language", "partial"]);
  const warnings = [...base(ctx).warnings, ...hit.warnings.filter((w) => !own.has(w.kind) || (w.kind === "partial" && !/more than one thing/.test(w.message)))];
  const a: Answer = { ...hit, warnings, traceId: ctx.trace, mode: "cache", question: ctx.g0.redacted, lang: ctx.g0.lang, latencyMs: Date.now() - ctx.t0, attempts: [] };
  ctx.emit({ event: "sources", data: { sources: a.sources } });
  ctx.emit({ event: "done", data: a });
  void telemetry({ campus_id: ctx.campus.id, route: "ask", outcome: a.outcome, mode: "cache", latency_ms: a.latencyMs, cache_hit: true });
  return a;
}

async function finish(ctx: Ctx, answer: Answer, opts: { cacheKey?: string | null; attempts?: Answer["attempts"] } = {}): Promise<Answer> {
  answer.latencyMs = Date.now() - ctx.t0;
  const persisted = await persist(ctx, answer);
  if (persisted && opts.cacheKey) await cache.put(ctx.campus.id, opts.cacheKey, answer.question, answer).catch(() => undefined);
  await Promise.allSettled([
    telemetry({ campus_id: ctx.campus.id, route: "ask", outcome: answer.outcome, mode: answer.mode, latency_ms: answer.latencyMs, cache_hit: false }),
    providerCalls(ctx.campus.id, opts.attempts ?? []),
  ]);
  ctx.emit({ event: "done", data: answer });
  return answer;
}

async function persist(ctx: Ctx, a: Answer): Promise<boolean> {
  const sb = serviceClient();
  const { error } = await sb.from("answers").insert({
    id: a.answerId, campus_id: ctx.campus.id, session_id: ctx.input.sessionId, question_redacted: a.question, lang: a.lang,
    outcome: a.outcome, mode: a.mode, payload: a, corpus_version: a.corpusVersion, latency_ms: a.latencyMs,
  });
  if (error) return false;
  const cites = [...new Map(a.sources.map((s) => [s.versionId, s])).values()];
  if (cites.length) await sb.from("answer_citations").insert(cites.map((s) => ({ answer_id: a.answerId, campus_id: ctx.campus.id, document_id: s.docId, version_id: s.versionId })));
  return true;
}

// ───────────────────────── helpers ─────────────────────────

function retrievalChaos(ctx: Ctx) {
  return { embeddingsDown: !!ctx.chaos.embeddings_down, retrievalSlowMs: ctx.chaos.retrieval_slow ? RETRIEVAL_SLOW_MS : 0 };
}

/**
 * One source per document version, at the rank of its best chunk. The two best documents carry up to 4 of
 * their ranked chunks, the rest 1 (the best-scoring chunk is often not the one with the answer: "Late fee" can
 * outrank "Last date"; the cap keeps prompts inside free-tier token limits).
 */
function dedupe(hits: Hit[]): Hit[] {
  const out = new Map<string, { hit: Hit; n: number; cap: number }>();
  for (const h of hits) {
    const cur = out.get(h.versionId);
    if (!cur) out.set(h.versionId, { hit: { ...h }, n: 1, cap: out.size < 2 ? 4 : 1 });
    else if (cur.n < cur.cap && !cur.hit.content.includes(h.content)) {
      const section = h.heading?.split(" — ").slice(1).join(" — ");
      cur.hit.content += `\n\n${section ? `${section}:\n` : ""}${h.content}`;
      cur.n++;
    }
  }
  return [...out.values()].map((x) => x.hit);
}

function toSources(hits: Hit[]): Source[] {
  return hits.map((h, i) => ({
    n: i + 1, docId: h.documentId, versionId: h.versionId, slug: h.slug, title: h.title, office: h.office, heading: h.heading,
    quote: h.content, url: h.url, effectiveFrom: h.effectiveFrom, effectiveTo: h.effectiveTo, reviewDue: h.reviewDue, lifecycle: h.lifecycle, version: h.version,
  }));
}

function freshnessWarnings(r: RetrievalResult, sources: Source[]): Warning[] {
  const refsOf = (ids: string[]) => sources.filter((s) => ids.includes(s.docId)).map((s) => s.n);
  const titleOf = (id: string) => sources.find((s) => s.docId === id)?.title ?? "a notice";
  const out: Warning[] = [];
  for (const f of r.freshness) {
    const refs = refsOf(f.documentIds);
    if (!refs.length) continue;
    const [a, b] = f.documentIds;
    switch (f.kind) {
      case "conflict":
        out.push({ kind: "conflict", message: `These notices disagree: ${f.documentIds.map(titleOf).join(" and ")}. Follow the office that published them, or ask them to confirm.`, refs });
        break;
      case "superseded":
        out.push({ kind: "superseded", message: `${titleOf(a)} was replaced by ${titleOf(b)}${f.detail.effectiveTo ? ` after ${formatIst(f.detail.effectiveTo)}` : ""}. Use the newer one.`, refs });
        break;
      case "expired":
        out.push({ kind: "expired", message: `${titleOf(a)} stopped applying${f.detail.effectiveTo ? ` on ${formatIst(f.detail.effectiveTo)}` : ""}. No newer notice was found.`, refs });
        break;
      case "stale":
        out.push({ kind: "stale", message: `${titleOf(a)} was due for review on ${formatIst(f.detail.reviewDue)}. It may be out of date; check with the office.`, refs });
        break;
      case "undated":
        out.push({ kind: "undated", message: `${titleOf(a)} has no effective date, so I can't tell if it's current.`, refs });
        break;
      case "future_effective":
        out.push({ kind: "future_effective", message: `${titleOf(a)} takes effect on ${f.detail.effectiveFrom ? formatIst(f.detail.effectiveFrom) : "a later date"}. Until then, the current notice applies.`, refs });
        break;
    }
  }
  return out;
}

const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
