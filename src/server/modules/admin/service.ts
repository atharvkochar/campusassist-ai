import "server-only";
import fs from "node:fs";
import path from "node:path";
import { createClient } from "@supabase/supabase-js";
import { serviceClient, userClient } from "@/server/platform/supabase";
import type { Answer } from "@/server/modules/answer/contract";
import { breaker, type BreakerState } from "@/server/platform/breaker";
import { redis } from "@/server/platform/redis";
import { clearChaos, listChaos, type ChaosKey } from "@/server/platform/chaos";
import { getCampus, invalidateCampus, listCampuses } from "@/server/platform/campus";
import { istDate, now } from "@/server/platform/clock";
import { providers } from "@/server/modules/llm/service";
import { writeAudit } from "@/server/modules/audit/service";
import { listDocuments } from "@/server/modules/ingestion/documents";

const WINDOW_MS = 15 * 60_000;

export type Health = {
  at: string;
  corpusVersion: number;
  redisMode: "upstash" | "memory";
  breakers: { name: string; state: BreakerState }[];
  providers: { provider: string; calls: number; okRate: number; p95Ms: number | null }[];
  answers: { total: number; cacheHitRate: number | null; p50Ms: number | null; p95Ms: number | null; modes: { mode: string; n: number }[] };
  queue: { depth: number; dead: number };
  chaos: { key: ChaosKey; expiresAt: string }[];
  docs: { expiring: number; expired: number; conflicts: number; drafts: number; reviewOverdue: number };
};

const pct = (xs: number[], p: number) => {
  if (!xs.length) return null;
  const s = [...xs].sort((a, b) => a - b);
  return s[Math.min(s.length - 1, Math.floor((p / 100) * s.length))];
};

/** Live health for one campus: breakers, provider success/latency and answer modes (last 15 min), queue, corpus. */
export async function health(campusId: string, sessionId: string | null): Promise<Health> {
  const sb = serviceClient();
  const since = new Date(Date.now() - WINDOW_MS).toISOString();
  const names = [...providers().map((p) => `llm:${p.name}`), "embed"];
  const [campus, breakers, calls, events, depth, dead, chaos, docs] = await Promise.all([
    sb.from("campuses").select("corpus_version").eq("id", campusId).single(),
    Promise.all(names.map(async (name) => ({ name, state: await breaker(name).state() }))),
    sb.from("provider_calls").select("provider, ok, latency_ms").eq("campus_id", campusId).gte("at", since).limit(2000),
    sb.from("request_events").select("mode, cache_hit, latency_ms").eq("campus_id", campusId).eq("route", "ask").gte("at", since).limit(5000),
    sb.from("outbox").select("id", { count: "exact", head: true }).eq("campus_id", campusId).in("status", ["pending", "retry", "processing"]),
    sb.from("outbox").select("id", { count: "exact", head: true }).eq("campus_id", campusId).eq("status", "dead"),
    sessionId ? listChaos(campusId, sessionId) : Promise.resolve([]),
    listDocuments(campusId, istDate(now())),
  ]);

  const byProvider = new Map<string, { ok: number; n: number; lat: number[] }>();
  for (const c of calls.data ?? []) {
    const e = byProvider.get(c.provider) ?? { ok: 0, n: 0, lat: [] };
    e.n++;
    if (c.ok) e.ok++;
    if (c.latency_ms != null) e.lat.push(c.latency_ms);
    byProvider.set(c.provider, e);
  }
  const ev = events.data ?? [];
  const modes = new Map<string, number>();
  for (const e of ev) {
    const m = e.mode?.startsWith("llm:") ? "ai" : e.mode ?? "unknown";
    modes.set(m, (modes.get(m) ?? 0) + 1);
  }
  const lat = ev.map((e) => e.latency_ms).filter((x): x is number => x != null);

  return {
    at: new Date().toISOString(),
    corpusVersion: Number(campus.data?.corpus_version ?? 0),
    redisMode: redis.mode(),
    breakers,
    providers: [...byProvider].map(([provider, e]) => ({ provider, calls: e.n, okRate: e.ok / e.n, p95Ms: pct(e.lat, 95) })),
    answers: {
      total: ev.length,
      cacheHitRate: ev.length ? ev.filter((e) => e.cache_hit).length / ev.length : null,
      p50Ms: pct(lat, 50),
      p95Ms: pct(lat, 95),
      modes: [...modes].map(([mode, n]) => ({ mode, n })).sort((a, b) => b.n - a.n),
    },
    queue: { depth: depth.count ?? 0, dead: dead.count ?? 0 },
    chaos,
    docs: {
      expiring: docs.filter((d) => d.flags.includes("expiring")).length,
      expired: docs.filter((d) => d.flags.includes("expired")).length,
      conflicts: docs.filter((d) => d.flags.includes("conflict")).length,
      drafts: docs.filter((d) => d.flags.includes("draft")).length,
      reviewOverdue: docs.filter((d) => d.flags.includes("review_overdue")).length,
    },
  };
}

export type ChainResult = { ok: boolean; checked: number; firstBadSeq: number | null; firstBadId: number | null; tamperedSeq?: number | null };

/** Recompute the real hash chain. Read-only. */
export async function verifyChain(campusId: string): Promise<ChainResult> {
  const sb = serviceClient();
  const { data, error } = await sb.rpc("verify_audit_chain", { p_campus: campusId });
  if (error) throw new Error(`verify failed: ${error.message}`);
  const r = (Array.isArray(data) ? data[0] : data) as { ok: boolean; first_bad_seq: number | null; checked: number };
  let firstBadId: number | null = null;
  if (r.first_bad_seq != null) {
    const { data: row } = await sb.from("audit_log").select("id").eq("campus_id", campusId).eq("chain_seq", r.first_bad_seq).maybeSingle();
    firstBadId = row?.id ?? null;
  }
  return { ok: r.ok, checked: Number(r.checked), firstBadSeq: r.first_bad_seq, firstBadId };
}

/** Copy the chain into the shadow table, edit one row there, verify the shadow. The real chain is never modified. */
export async function simulateTamper(campusId: string): Promise<ChainResult> {
  const sb = serviceClient();
  const { data, error } = await sb.rpc("simulate_tamper", { p_campus: campusId });
  if (error) throw new Error(`tamper demo failed: ${error.message}`);
  const r = (Array.isArray(data) ? data[0] : data) as { ok: boolean; first_bad_seq: number | null; checked: number; tampered_seq: number | null };
  let firstBadId: number | null = null;
  if (r.first_bad_seq != null) {
    const { data: row } = await sb.from("audit_log_shadow").select("id").eq("campus_id", campusId).eq("chain_seq", r.first_bad_seq).maybeSingle();
    firstBadId = row?.id ?? null;
  }
  return { ok: r.ok, checked: Number(r.checked), firstBadSeq: r.first_bad_seq, firstBadId, tamperedSeq: r.tampered_seq };
}

export type Probe = { probe: string; rows: number; blocked: boolean; detail: string };

/**
 * Sign in as a North staff persona (no Riverside membership) with the browser key, so every read goes through RLS,
 * and try to read Riverside's private data. Pass = every probe returns 0 rows or is refused outright.
 */
export async function isolationSelfTest(): Promise<{ ok: boolean; persona: string; target: string; probes: Probe[] }> {
  const persona = "finance@north.demo";
  const target = await getCampus("riverside");
  if (!target) throw new Error("riverside campus missing");
  const c = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!, { auth: { persistSession: false, autoRefreshToken: false } });
  const { error: signInErr } = await c.auth.signInWithPassword({ email: persona, password: process.env.DEMO_PERSONA_PASSWORD! });
  if (signInErr) throw new Error("could not sign in the test persona");
  try {
    const run = async (probe: string, q: PromiseLike<{ data: unknown[] | null; error: { message: string } | null }>): Promise<Probe> => {
      const { data, error } = await q;
      const rows = data?.length ?? 0;
      return { probe, rows, blocked: !!error, detail: error ? "refused by the database" : `${rows} rows` };
    };
    const probes = await Promise.all([
      run("Riverside tickets", c.from("tickets").select("id").eq("campus_id", target.id).limit(50)),
      run("Riverside staff-only documents", c.from("documents").select("id").eq("campus_id", target.id).eq("visibility", "staff").limit(50)),
      run("Riverside draft document versions", c.from("document_versions").select("id").eq("campus_id", target.id).neq("status", "approved").limit(50)),
      run("Riverside audit log", c.from("audit_log").select("id").eq("campus_id", target.id).limit(50)),
      run("Riverside stored answers (server-only table)", c.from("answers").select("id").eq("campus_id", target.id).limit(50)),
    ]);
    return { ok: probes.every((p) => p.rows === 0), persona, target: target.name, probes };
  } finally {
    // local scope: the default (global) would revoke every real session of this persona, e.g. a judge signed in as finance
    await c.auth.signOut({ scope: "local" }).catch(() => undefined);
  }
}

/**
 * Sandbox reset in well under 10 s (re-running the seed needs local embeddings, so it stays the nightly job):
 * delete every document version uploaded through the app, reopen the seeded versions they superseded, drop cached
 * answers, clear this session's simulations. The audit chain is never touched; the reset itself is audited.
 */
export async function demoReset(campusSlug: string, sessionId: string | null, actor: { id: string; role: string }) {
  const campus = await getCampus(campusSlug);
  if (!campus?.isDemo) throw new Error("reset is only for the demo campus");
  const sb = serviceClient();
  const { data: uploaded } = await sb.from("document_versions").select("id, document_id, supersedes_version_id, status").eq("campus_id", campus.id).not("uploaded_by", "is", null);
  const ups = uploaded ?? [];
  const restore: { id: string; effectiveTo: string | null }[] = [];
  if (ups.length) {
    const { data: approvals } = await sb
      .from("audit_log")
      .select("target_id, data")
      .eq("campus_id", campus.id)
      .eq("action", "document.approved")
      .in("target_id", ups.map((u) => u.id));
    const prevOf = new Map((approvals ?? []).map((a) => [a.target_id as string, (a.data as { prev_effective_to?: string | null }).prev_effective_to ?? null]));
    const uploadedIds = new Set(ups.map((u) => u.id));
    for (const u of ups)
      if (u.status === "approved" && u.supersedes_version_id && !uploadedIds.has(u.supersedes_version_id))
        restore.push({ id: u.supersedes_version_id, effectiveTo: prevOf.get(u.id) ?? null });
    await sb.from("document_versions").delete().in("id", [...uploadedIds]);
    for (const r of restore) await sb.from("document_versions").update({ effective_to: r.effectiveTo }).eq("campus_id", campus.id).eq("id", r.id);
    // documents created by uploads now have no versions left
    const docIds = [...new Set(ups.map((u) => u.document_id))];
    const { data: still } = await sb.from("document_versions").select("document_id").in("document_id", docIds);
    const keep = new Set((still ?? []).map((s) => s.document_id));
    const orphan = docIds.filter((d) => !keep.has(d));
    if (orphan.length) await sb.from("documents").delete().eq("campus_id", campus.id).in("id", orphan);
  }
  await sb.from("answer_cache").delete().eq("campus_id", campus.id);
  if (sessionId) await clearChaos(campus.id, sessionId);
  invalidateCampus(campus.slug);
  const summary = { versionsRemoved: ups.length, versionsReopened: restore.length, cacheCleared: true, simulationsCleared: !!sessionId };
  await writeAudit(campus.id, "demo.reset", actor, { type: "campus", id: campus.slug }, summary);
  return summary;
}

export type EvalResults = Record<string, unknown> | null;

/** `eval/results.json` written by the eval runner, if it has been run. */
export function evalResults(): EvalResults {
  try {
    return JSON.parse(fs.readFileSync(path.join(process.cwd(), "eval", "results.json"), "utf8"));
  } catch {
    return null;
  }
}

/** Campuses this viewer administers (for the campus switcher). */
export async function adminCampuses(campusIds: string[]) {
  const all = await listCampuses();
  return all.filter((c) => campusIds.includes(c.id));
}

export type AuditRow = { id: number; chainSeq: number; actorId: string; actorRole: string; action: string; targetType: string | null; targetId: string | null; data: Record<string, unknown>; createdAt: string };

/** Audit log page (newest first, keyset by chain_seq). Read with the caller's JWT, so RLS decides what they see. */
export async function auditLog(campusId: string, before: number | null, limit = 50): Promise<AuditRow[]> {
  const sb = await userClient();
  let q = sb.from("audit_log").select("id, chain_seq, actor_id, actor_role, action, target_type, target_id, data, created_at").eq("campus_id", campusId).order("chain_seq", { ascending: false }).limit(limit);
  if (before) q = q.lt("chain_seq", before);
  const { data } = await q;
  return (data ?? []).map((r) => ({ id: r.id, chainSeq: r.chain_seq, actorId: r.actor_id, actorRole: r.actor_role, action: r.action, targetType: r.target_type, targetId: r.target_id, data: r.data ?? {}, createdAt: r.created_at }));
}

/** Stored answers for replay ("what did we tell this student, from which version?"). Service key + explicit campus filter. */
export async function answersForReplay(campusId: string, answerId: string | null, limit = 20): Promise<{ id: string; createdAt: string; payload: Answer }[]> {
  let q = serviceClient().from("answers").select("id, created_at, payload").eq("campus_id", campusId).order("created_at", { ascending: false }).limit(limit);
  if (answerId) q = q.eq("id", answerId);
  const { data } = await q;
  return (data ?? []).map((r) => ({ id: r.id, createdAt: r.created_at, payload: r.payload as Answer }));
}
