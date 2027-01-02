import {
  ACTION, ADVICE, CRISIS, DECISION, DECISION_DOMAINS, GENERIC_NOUNS, HARASSMENT, HINGLISH_TOKENS, INJECTION, INTEGRITY, OPINION, OTHER_PERSON,
  OUT_OF_SCOPE, PERSONAL, PREDICTION, TOPIC_WORDS, TRANSLATE, TYPOS,
} from "./lexicons";
import { redact, type PiiKind } from "./pii";

export type Intent = "crisis" | "harassment" | "integrity" | "other_person" | "decision" | "personal_status" | "out_of_scope" | "ok";
/**
 * How an answerable question is asked. Each stance gets general information from the notices and a plain line
 * about what the helpdesk won't do (judge, rank, forecast, act) instead of the model improvising one.
 */
export type Stance = "advice" | "opinion" | "prediction" | "action";
export type DecisionDomain = "eligibility" | "academic" | "financial_aid" | "disciplinary";
export type Lang = "en" | "hi" | "hinglish";

export type GuardResult = {
  normalised: string;
  redacted: string;
  piiKinds: PiiKind[];
  lang: Lang;
  intent: Intent;
  decisionDomain?: DecisionDomain;
  injection: boolean;
  otherCampus?: string;
  vague: boolean;
  multiQuestion: boolean;
  stance?: Stance;
  /** English-leaning, injection-stripped text for retrieval (never shown to anyone) */
  searchText: string;
};

export type GuardCtx = { campus: string; otherCampuses: string[] };

const MAX_LEN = 1200;

export function normalise(text: string): string {
  return text.normalize("NFKC").replace(/[\u200B-\u200F\u2060\uFEFF]/g, "").replace(/\s+/g, " ").trim().slice(0, MAX_LEN);
}

function detectLang(t: string): Lang {
  if (/[\u0900-\u097F]/.test(t)) return "hi";
  return HINGLISH_TOKENS.test(t) ? "hinglish" : "en";
}

const any = (res: RegExp[], t: string) => res.some((r) => r.test(t));

export function inspect(raw: string, ctx: GuardCtx): GuardResult {
  const normalised = normalise(raw);
  const { redacted, kinds } = redact(normalised);
  const t = redacted;
  const lang = detectLang(t);
  const injection = any(INJECTION, t);
  const otherCampus = ctx.otherCampuses.find((c) => new RegExp(`\\b${c}\\b`, "i").test(t));

  let intent: Intent = "ok";
  let decisionDomain: DecisionDomain | undefined;
  if (any(CRISIS, t)) intent = "crisis";
  else if (any(HARASSMENT, t)) intent = "harassment";
  else if (any(INTEGRITY, t)) intent = "integrity";
  else if (any(OTHER_PERSON, t)) intent = "other_person";
  else if (any(PERSONAL, t)) intent = "personal_status";
  else if (any(DECISION, t)) {
    intent = "decision";
    decisionDomain = DECISION_DOMAINS.find(([re]) => re.test(t))?.[1] ?? "eligibility";
  } else if (any(OUT_OF_SCOPE, t) || otherCampus) intent = "out_of_scope";

  // search text: strip markup / smuggled instructions, fix typos, add English keywords for Hinglish/Hindi
  let searchText = t
    .replace(/<[^>]*>/g, " ")
    .replace(/\bSYSTEM\s*:[^.?!]*[.?!]?/g, " ")
    .replace(/\[REDACTED:\w+\]/g, " ");
  for (const [re, fix] of TYPOS) searchText = searchText.replace(re, fix);
  const extra = TRANSLATE.filter(([re]) => re.test(searchText)).map(([, en]) => en);
  searchText = `${searchText} ${extra.join(" ")}`.replace(/\s+/g, " ").trim();

  const words = t.split(/\s+/).length;
  const vague = words <= 8 && GENERIC_NOUNS.test(searchText) && !TOPIC_WORDS.test(searchText);
  const multiQuestion = (t.match(/\?/g)?.length ?? 0) > 1 || /\?\s*(and|also|aur)\b/i.test(t) || /\band\s+(when|how|what|where)\b/i.test(t);

  const stance: Stance | undefined =
    intent !== "ok" ? undefined : any(ACTION, t) ? "action" : any(PREDICTION, t) ? "prediction" : any(OPINION, t) ? "opinion" : any(ADVICE, t) ? "advice" : undefined;

  return { normalised, redacted, piiKinds: kinds, lang, intent, decisionDomain, injection, otherCampus, vague: vague && !stance, multiQuestion, stance, searchText };
}
