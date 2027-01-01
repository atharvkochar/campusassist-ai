import "server-only";
import { createHash } from "node:crypto";
import { serviceClient } from "@/server/platform/supabase";
import { redis } from "@/server/platform/redis";
import type { Answer } from "@/server/modules/answer/contract";

export function normaliseForKey(text: string): string {
  return text.toLowerCase().replace(/[^\p{L}\p{N}\s]/gu, " ").replace(/\s+/g, " ").trim();
}

/** Version-aware key: any publish/expiry bumps corpus_version, so stale answers simply stop matching. */
export function cacheKey(p: { campusId: string; corpusVersion: number; lang: string; text: string }): string {
  return createHash("sha256").update(`${p.campusId}|${p.corpusVersion}|${p.lang}|${normaliseForKey(p.text)}`).digest("hex").slice(0, 40);
}

export async function get(campusId: string, key: string): Promise<Answer | null> {
  const { data } = await serviceClient()
    .from("answer_cache")
    .select("created_at, answers(payload)")
    .eq("campus_id", campusId)
    .eq("cache_key", key)
    .maybeSingle();
  const payload = (data as unknown as { created_at: string; answers: { payload: Answer } } | null)?.answers?.payload;
  if (!payload) return null;
  return { ...payload, cache: { ageSec: Math.round((Date.now() - Date.parse(data!.created_at)) / 1000) } };
}

export async function put(campusId: string, key: string, question: string, answer: Answer): Promise<void> {
  const sb = serviceClient();
  const { error } = await sb.from("answer_cache").upsert({ campus_id: campusId, cache_key: key, answer_id: answer.answerId, question, hits: 0, created_at: new Date().toISOString() });
  if (error) return;
  const docs = [...new Set(answer.sources.map((s) => s.docId))];
  await sb.from("answer_cache_docs").delete().eq("campus_id", campusId).eq("cache_key", key);
  if (docs.length) await sb.from("answer_cache_docs").insert(docs.map((d) => ({ campus_id: campusId, cache_key: key, document_id: d })));
}

/** Drop cached answers that cited these documents. Returns the affected questions (for re-warming). */
export async function invalidateDocs(campusId: string, documentIds: string[]): Promise<string[]> {
  if (!documentIds.length) return [];
  const sb = serviceClient();
  const { data } = await sb.from("answer_cache_docs").select("cache_key").eq("campus_id", campusId).in("document_id", documentIds);
  const keys = [...new Set((data ?? []).map((r) => r.cache_key))];
  if (!keys.length) return [];
  const { data: rows } = await sb.from("answer_cache").delete().eq("campus_id", campusId).in("cache_key", keys).select("question");
  return (rows ?? []).map((r) => r.question);
}

/**
 * Single-flight: N identical concurrent questions → 1 computation. The winner holds a lock; others poll the cache.
 * If the winner fails or the cache is not written in time, waiters compute themselves (liveness over dedup).
 */
export async function singleFlight<T>(key: string, campusId: string, compute: () => Promise<T>, fromCache: () => Promise<T | null>): Promise<T> {
  const lockKey = `sf:${campusId}:${key}`;
  const won = await redis.setNxPx(lockKey, "1", 8000);
  if (won) {
    try {
      return await compute();
    } finally {
      await redis.del(lockKey);
    }
  }
  const until = Date.now() + 7000;
  while (Date.now() < until) {
    await new Promise((r) => setTimeout(r, 250));
    const hit = await fromCache();
    if (hit) return hit;
    if (!(await redis.get(lockKey))) break;
  }
  return (await fromCache()) ?? compute();
}
