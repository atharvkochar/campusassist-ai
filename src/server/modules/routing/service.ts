import "server-only";
import { createHash } from "node:crypto";
import { after } from "next/server";
import type { SupabaseClient } from "@supabase/supabase-js";
import { serviceClient } from "@/server/platform/supabase";
import { getDepartments, type Campus, type Department } from "@/server/platform/campus";
import type { ChaosFlags } from "@/server/platform/chaos";
import { redact } from "@/server/modules/guard/pii";
import { writeAudit } from "@/server/modules/audit/service";
import { AskError } from "@/server/modules/answer/pipeline";
import type { Answer, RouteOffer } from "@/server/modules/answer/contract";
import { classify } from "./classify";

export const MAX_ATTEMPTS = 5;
export const LOW_CONFIDENCE = 0.6;

export type TicketStatus = "submitted" | "retrying" | "delivered" | "in_progress" | "replied" | "resolved" | "dead_letter";
export type Actor = { id: string; name: string; role: string };
export type CaseEvent = { kind: string; at: string; note: string | null };

export type CreatedCase = { id: string; publicNo: string; status: TicketStatus; merged: boolean; departmentName: string; dueAt: string };

export type StudentCase = {
  id: string;
  publicNo: string;
  status: TicketStatus;
  attempts: number;
  departmentName: string;
  question: string;
  createdAt: string;
  updatedAt: string;
  dueAt: string;
  reply: string | null;
  events: CaseEvent[];
};

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export const isTicketId = (id: string) => UUID_RE.test(id);

const sha256 = (s: string) => createHash("sha256").update(s).digest("hex");
const questionHash = (q: string) => sha256(q.toLowerCase().replace(/\s+/g, " ").trim());
const iso = () => new Date().toISOString();

/** Run a drain after the response is sent. Outside a request (tests, scripts) `after` throws: the caller drains itself. */
export function scheduleDrain() {
  try {
    after(() => drain().then(() => undefined, (e) => console.error("[drain]", e)));
  } catch {
    /* not in a request scope */
  }
}

function deptName(depts: Department[], id: string) {
  return depts.find((d) => d.id === id)?.name ?? "Helpdesk";
}

/** Why this office, in words, for staff. Student overrides of the suggestion are flagged as low confidence. */
function routingFor(offer: RouteOffer | undefined, dept: Department): { reason: string; confidence: number } {
  if (offer && offer.departmentSlug === dept.slug) return { reason: offer.reason, confidence: offer.confidence };
  return {
    reason: offer ? `The student chose the ${dept.name} (CampusAssist suggested the ${offer.departmentName}).` : `The student chose the ${dept.name}.`,
    confidence: 0.5,
  };
}

async function loadCreated(campus: Campus, id: string, merged: boolean): Promise<CreatedCase> {
  const { data, error } = await serviceClient().from("tickets").select("id, public_no, status, department_id, due_at").eq("campus_id", campus.id).eq("id", id).single();
  if (error || !data) throw new Error(`ticket reload failed: ${error?.message}`);
  const depts = await getDepartments(campus);
  return { id: data.id, publicNo: data.public_no, status: data.status, merged, departmentName: deptName(depts, data.department_id), dueAt: data.due_at };
}

/**
 * Create a case: ticket + 'submitted' event + outbox row in one RPC transaction.
 * Idempotent per (session, key); an open case with the same question from the same session is merged instead.
 * The question is PII-redacted; the roll number lives only in its own column.
 */
export async function createCase(p: {
  campus: Campus;
  departmentSlug: string;
  question: string;
  answerId?: string | null;
  rollNo?: string | null;
  consent: boolean;
  sessionId: string;
  requesterId?: string | null;
  idempotencyKey: string;
  chaos: ChaosFlags;
}): Promise<CreatedCase> {
  const { campus } = p;
  if (!p.consent) throw new AskError(422, "Consent needed", "Tick the box to let us send your question to the office.");
  const depts = await getDepartments(campus);
  const dept = depts.find((d) => d.slug === p.departmentSlug && d.id);
  if (!dept) throw new AskError(422, "Unknown office", "Pick one of the offices in the list.");

  const sb = serviceClient();
  const idem = `${p.sessionId}:${p.idempotencyKey}`.slice(0, 200); // scoped, so one session can't replay another's key

  const prior = await sb.from("tickets").select("id").eq("campus_id", campus.id).eq("idempotency_key", idem).maybeSingle();
  if (prior.data) return loadCreated(campus, prior.data.id, false);

  const question = redact(p.question.trim()).redacted;
  const hash = questionHash(question);

  // anonymous students have no requester_id, so merge open duplicates by session here (the RPC merges by requester_id)
  if (!p.requesterId) {
    const open = await sb
      .from("tickets")
      .select("id")
      .eq("campus_id", campus.id)
      .eq("requester_session", p.sessionId)
      .eq("question_hash", hash)
      .not("status", "in", "(resolved,dead_letter)")
      .limit(1)
      .maybeSingle();
    if (open.data) {
      await sb.from("ticket_events").insert({ campus_id: campus.id, ticket_id: open.data.id, kind: "merged", actor: "system", note: "Same question asked again" });
      return loadCreated(campus, open.data.id, true);
    }
  }

  let answerId: string | null = null;
  let offer: RouteOffer | undefined;
  if (p.answerId) {
    const { data } = await sb.from("answers").select("id, payload").eq("campus_id", campus.id).eq("id", p.answerId).maybeSingle();
    if (data) {
      answerId = data.id;
      offer = (data.payload as Answer).routeOffer;
    }
  }
  offer ??= classify({ text: question, depts });
  const { reason, confidence } = routingFor(offer, dept);
  const rollNo = p.rollNo?.trim().replace(/[^A-Za-z0-9/-]/g, "").slice(0, 20) || null;
  const chaos = Object.fromEntries(Object.entries(p.chaos).filter(([, v]) => v));

  const { data, error } = await sb.rpc("create_case", {
    p_campus: campus.id, p_department: dept.id, p_requester: p.requesterId ?? null, p_session: p.sessionId,
    p_question: question, p_question_hash: hash, p_answer_id: answerId, p_roll_no: rollNo, p_consent: true,
    p_reason: reason, p_confidence: confidence, p_idem: idem, p_dept_slug: dept.slug, p_chaos: chaos,
  });
  if (error) {
    // a concurrent retry with the same key won the insert race
    if (error.code === "23505") {
      const again = await sb.from("tickets").select("id").eq("campus_id", campus.id).eq("idempotency_key", idem).maybeSingle();
      if (again.data) return loadCreated(campus, again.data.id, false);
    }
    throw new Error(`create_case failed: ${error.message}`);
  }
  const row = (data as { ticket_id: string; merged: boolean }[])[0];
  scheduleDrain();
  return loadCreated(campus, row.ticket_id, row.merged);
}

// ───────────────────────── outbox drain ─────────────────────────

type OutboxRow = { id: number; campus_id: string; topic: string; payload: { ticket_id?: string }; attempts: number; chaos: ChaosFlags | null };

/** min(2^n × 10 s, 10 min) + up to 20 % jitter, n = failures so far (before this one). */
export function backoffMs(priorAttempts: number, rand = Math.random()): number {
  const base = Math.min(2 ** priorAttempts * 10_000, 600_000);
  return base + Math.floor(rand * base * 0.2);
}

async function deliver(row: OutboxRow) {
  if (row.topic !== "route" || !row.payload?.ticket_id) return;
  if (row.chaos?.routing_down) throw new Error("routing service unavailable (simulated)");
  const sb = serviceClient();
  const { data: t } = await sb.from("tickets").select("id, status, department_id").eq("campus_id", row.campus_id).eq("id", row.payload.ticket_id).maybeSingle();
  if (!t || !["submitted", "retrying"].includes(t.status)) return; // deleted or already moved on
  const { error } = await sb.from("tickets").update({ status: "delivered", updated_at: iso() }).eq("id", t.id).in("status", ["submitted", "retrying"]);
  if (error) throw new Error(error.message);
  const { data: d } = await sb.from("departments").select("name").eq("id", t.department_id).maybeSingle();
  await sb.from("ticket_events").insert({ campus_id: row.campus_id, ticket_id: t.id, kind: "delivered", actor: "system", note: `Delivered to the ${d?.name ?? "office"}` });
}

async function fail(row: OutboxRow, err: string): Promise<"retried" | "dead"> {
  const sb = serviceClient();
  const n = row.attempts + 1;
  const ticketId = row.payload?.ticket_id;
  if (n >= MAX_ATTEMPTS) {
    await sb.from("outbox").update({ status: "dead", attempts: n, locked_until: null, last_error: err }).eq("id", row.id);
    if (ticketId) {
      const { data: helpdesk } = await sb.from("departments").select("id, name").eq("campus_id", row.campus_id).eq("is_default", true).maybeSingle();
      const { data: t } = await sb.from("tickets").select("department_id").eq("id", ticketId).maybeSingle();
      const { error } = await sb
        .from("tickets")
        .update({ status: "dead_letter", attempts: n, updated_at: iso(), ...(helpdesk ? { department_id: helpdesk.id } : {}) })
        .eq("id", ticketId)
        .in("status", ["submitted", "retrying"]);
      if (!error) {
        await sb.from("ticket_events").insert({
          campus_id: row.campus_id, ticket_id: ticketId, kind: "dead_lettered", actor: "system",
          note: "Sent to the Helpdesk instead, they'll pass it on",
          data: { from_department: t?.department_id ?? null, error: err, attempts: n },
        });
      }
    }
    return "dead";
  }
  await sb.from("outbox").update({ status: "retry", attempts: n, locked_until: null, last_error: err, next_attempt_at: new Date(Date.now() + backoffMs(row.attempts)).toISOString() }).eq("id", row.id);
  if (ticketId) {
    await sb.from("tickets").update({ status: "retrying", attempts: n, updated_at: iso() }).eq("id", ticketId).in("status", ["submitted", "retrying"]);
    await sb.from("ticket_events").insert({ campus_id: row.campus_id, ticket_id: ticketId, kind: "delivery_failed", actor: "system", note: `Delivery attempt ${n} of ${MAX_ATTEMPTS} failed; retrying`, data: { error: err } });
  }
  return "retried";
}

/** Lease ready outbox rows (SKIP LOCKED) and deliver them. Safe to run concurrently from after(), pg_cron and "Retry now". */
export async function drain(limit = 20): Promise<{ claimed: number; delivered: number; retried: number; dead: number }> {
  const sb = serviceClient();
  const { data, error } = await sb.rpc("claim_outbox", { p_limit: limit });
  if (error) throw new Error(`claim_outbox failed: ${error.message}`);
  const rows = (data ?? []) as OutboxRow[];
  const out = { claimed: rows.length, delivered: 0, retried: 0, dead: 0 };
  for (const row of rows) {
    try {
      try {
        await deliver(row);
      } catch (e) {
        out[await fail(row, (e as Error).message)]++;
        continue;
      }
      await sb.from("outbox").update({ status: "done", attempts: row.attempts + 1, locked_until: null, last_error: null }).eq("id", row.id);
      out.delivered++;
    } catch (e) {
      console.error("[drain] row", row.id, e); // lease expires in 60 s and the row is claimed again
    }
  }
  return out;
}

// ───────────────────────── student reads (by anonymous session) ─────────────────────────

export async function getCaseForSession(campus: Campus, id: string, sessionId: string): Promise<StudentCase | null> {
  if (!isTicketId(id) || !sessionId) return null;
  const sb = serviceClient();
  const { data: t } = await sb
    .from("tickets")
    .select("id, public_no, status, attempts, department_id, question_redacted, created_at, updated_at, due_at, reply")
    .eq("campus_id", campus.id)
    .eq("id", id)
    .eq("requester_session", sessionId)
    .maybeSingle();
  if (!t) return null;
  const [depts, ev] = await Promise.all([
    getDepartments(campus),
    sb.from("ticket_events").select("kind, note, created_at").eq("campus_id", campus.id).eq("ticket_id", id).order("id"),
  ]);
  return {
    id: t.id, publicNo: t.public_no, status: t.status, attempts: t.attempts, departmentName: deptName(depts, t.department_id),
    question: t.question_redacted, createdAt: t.created_at, updatedAt: t.updated_at, dueAt: t.due_at, reply: t.reply,
    events: (ev.data ?? []).map((e) => ({ kind: e.kind, at: e.created_at, note: e.note })),
  };
}

export async function listCasesForSession(campus: Campus, sessionId: string) {
  if (!sessionId) return [];
  const [{ data }, depts] = await Promise.all([
    serviceClient()
      .from("tickets")
      .select("id, public_no, status, department_id, created_at, updated_at")
      .eq("campus_id", campus.id)
      .eq("requester_session", sessionId)
      .order("created_at", { ascending: false })
      .limit(50),
    getDepartments(campus),
  ]);
  return (data ?? []).map((t) => ({ id: t.id as string, publicNo: t.public_no as string, status: t.status as TicketStatus, departmentName: deptName(depts, t.department_id), createdAt: t.created_at as string, updatedAt: t.updated_at as string }));
}

// ───────────────────────── staff (reads through the user's RLS client) ─────────────────────────

export type InboxItem = {
  id: string;
  publicNo: string;
  status: TicketStatus;
  departmentId: string;
  departmentName: string;
  question: string;
  confidence: number | null;
  createdAt: string;
  updatedAt: string;
  dueAt: string;
};

export type StaffCase = InboxItem & {
  reason: string | null;
  hasRoll: boolean;
  reply: string | null;
  attempts: number;
  events: (CaseEvent & { actor: string; data: Record<string, unknown> })[];
  answer: { outcome: string; blocks: { text: string }[]; sources: { n: number; title: string; office: string; version: number; effectiveFrom: string | null }[] } | null;
};

const STAFF_COLS = "id, public_no, status, department_id, question_redacted, routing_confidence, routing_reason, created_at, updated_at, due_at, reply, attempts, answer_id, roll_no";

/** Cases this staff member may see (RLS decides), excluding ones still on their way. */
export async function listInbox(sb: SupabaseClient, campus: Campus): Promise<InboxItem[]> {
  const [{ data, error }, depts] = await Promise.all([
    sb.from("tickets").select(STAFF_COLS).eq("campus_id", campus.id).not("status", "in", "(submitted,retrying)").order("created_at", { ascending: true }).limit(300),
    getDepartments(campus),
  ]);
  if (error) throw new Error(`inbox read failed: ${error.message}`);
  return (data ?? []).map((t) => toItem(t, depts));
}

function toItem(t: Record<string, any>, depts: Department[]): InboxItem { // eslint-disable-line @typescript-eslint/no-explicit-any
  return {
    id: t.id, publicNo: t.public_no, status: t.status, departmentId: t.department_id, departmentName: deptName(depts, t.department_id),
    question: t.question_redacted, confidence: t.routing_confidence, createdAt: t.created_at, updatedAt: t.updated_at, dueAt: t.due_at,
  };
}

/** One case, if RLS lets this user see it. The answer the student saw is read with the service key only after that check. */
export async function getStaffCase(sb: SupabaseClient, campus: Campus, id: string): Promise<StaffCase | null> {
  if (!isTicketId(id)) return null;
  const { data: t } = await sb.from("tickets").select(STAFF_COLS).eq("campus_id", campus.id).eq("id", id).maybeSingle();
  if (!t) return null;
  const [depts, ev, ans] = await Promise.all([
    getDepartments(campus),
    sb.from("ticket_events").select("kind, note, actor, data, created_at").eq("ticket_id", id).order("id"),
    t.answer_id ? serviceClient().from("answers").select("payload").eq("campus_id", campus.id).eq("id", t.answer_id).maybeSingle() : Promise.resolve({ data: null }),
  ]);
  const a = ans.data?.payload as Answer | undefined;
  return {
    ...toItem(t, depts),
    reason: t.routing_reason, hasRoll: !!t.roll_no, reply: t.reply, attempts: t.attempts,
    events: (ev.data ?? []).map((e) => ({ kind: e.kind, at: e.created_at, note: e.note, actor: e.actor, data: e.data ?? {} })),
    answer: a
      ? {
          outcome: a.outcome,
          blocks: (a.blocks ?? []).map((b) => ({ text: b.text })),
          sources: (a.sources ?? []).map((s) => ({ n: s.n, title: s.title, office: s.office, version: s.version, effectiveFrom: s.effectiveFrom })),
        }
      : null,
  };
}

// ───────────────────────── staff actions (FSM-guarded, audited) ─────────────────────────

const CAN: Record<"start" | "reply" | "resolve" | "reassign" | "view", TicketStatus[]> = {
  view: ["submitted", "retrying", "delivered", "in_progress", "replied", "resolved", "dead_letter"],
  start: ["delivered", "dead_letter", "replied"],
  reply: ["delivered", "dead_letter", "in_progress", "replied"],
  resolve: ["delivered", "dead_letter", "in_progress", "replied"],
  reassign: ["submitted", "retrying", "delivered", "in_progress", "replied", "dead_letter"],
};

type Ctx = { campus: Campus; ticketId: string; actor: Actor; sb: SupabaseClient };

/** Access check through RLS, then the current row through the service key (so the write can't race a stale read). */
async function guard(c: Ctx, action: keyof typeof CAN) {
  const { data: visible } = await c.sb.from("tickets").select("id").eq("campus_id", c.campus.id).eq("id", c.ticketId).maybeSingle();
  if (!visible) throw new AskError(404, "Not found", "This case belongs to another office, or it no longer exists.");
  const { data: t } = await serviceClient().from("tickets").select("id, status, department_id, roll_no").eq("campus_id", c.campus.id).eq("id", c.ticketId).single();
  if (!t) throw new AskError(404, "Not found", "This case no longer exists.");
  if (!CAN[action].includes(t.status)) throw new AskError(409, "Not allowed now", `This case is ${t.status.replace("_", " ")}, so it can't be changed that way. Refresh to see the latest.`);
  return t as { id: string; status: TicketStatus; department_id: string; roll_no: string | null };
}

async function setStatus(c: Ctx, patch: Record<string, unknown>, event: { kind: string; note: string; data?: Record<string, unknown> }) {
  const sb = serviceClient();
  const { error } = await sb.from("tickets").update({ ...patch, updated_at: iso() }).eq("campus_id", c.campus.id).eq("id", c.ticketId);
  if (error) {
    if (/illegal ticket transition/.test(error.message)) throw new AskError(409, "Not allowed now", "Someone else just changed this case. Refresh to see the latest.");
    throw new Error(error.message);
  }
  await sb.from("ticket_events").insert({ campus_id: c.campus.id, ticket_id: c.ticketId, kind: event.kind, actor: `staff:${c.actor.name}`, note: event.note, data: event.data ?? {} });
}

const audit = (c: Ctx, action: string, data: Record<string, unknown> = {}) =>
  writeAudit(c.campus.id, action, { id: c.actor.id, role: c.actor.role }, { type: "ticket", id: c.ticketId }, data);

export async function startWork(c: Ctx) {
  await guard(c, "start");
  await setStatus(c, { status: "in_progress" }, { kind: "started", note: "The office is working on it" });
  await audit(c, "case.start");
}

export async function reply(c: Ctx, text: string) {
  const body = text.trim();
  if (body.length < 2) throw new AskError(422, "Reply is empty", "Write a reply first.");
  await guard(c, "reply");
  await setStatus(c, { status: "replied", reply: body }, { kind: "replied", note: "The office replied" });
  await audit(c, "case.reply", { chars: body.length });
}

export async function resolve(c: Ctx) {
  await guard(c, "resolve");
  await setStatus(c, { status: "resolved" }, { kind: "resolved", note: "Marked resolved" });
  await audit(c, "case.resolve");
}

export async function reassign(c: Ctx, toDeptSlug: string, reason: string) {
  const why = reason.trim();
  if (why.length < 3) throw new AskError(422, "Reason needed", "Say why this belongs to another office.");
  const t = await guard(c, "reassign");
  const depts = await getDepartments(c.campus);
  const to = depts.find((d) => d.slug === toDeptSlug && d.id);
  if (!to) throw new AskError(422, "Unknown office", "Pick one of the offices in the list.");
  if (to.id === t.department_id) throw new AskError(422, "Same office", "This case is already with that office.");
  // new office sees it as new; cases still on their way or already answered keep their status
  const status = ["delivered", "in_progress", "dead_letter"].includes(t.status) ? "delivered" : t.status;
  const from = deptName(depts, t.department_id);
  await setStatus(c, { department_id: to.id, status }, { kind: "reassigned", note: `Moved to the ${to.name}`, data: { from, to: to.name, reason: why } });
  await audit(c, "case.reassign", { from, to: to.name, reason: why });
}

/** Roll number is hidden by default; revealing it is audited. */
export async function revealRoll(c: Ctx): Promise<string | null> {
  const t = await guard(c, "view");
  await audit(c, "case.reveal_roll");
  return t.roll_no;
}
