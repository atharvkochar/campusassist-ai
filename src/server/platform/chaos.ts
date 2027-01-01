import "server-only";
import { serviceClient } from "./supabase";

export const CHAOS_KEYS = ["llm_primary_down", "llm_all_down", "retrieval_slow", "embeddings_down", "routing_down", "redis_down", "traffic_spike"] as const;
export type ChaosKey = (typeof CHAOS_KEYS)[number];
export type ChaosFlags = Partial<Record<ChaosKey, boolean>>;
export const CHAOS_TTL_MS = 10 * 60_000;

export const CHAOS_LABELS: Record<ChaosKey, { label: string; effect: string }> = {
  llm_primary_down: { label: "Primary AI provider down", effect: "Groq 120b fails; the ladder moves to the next provider." },
  llm_all_down: { label: "All AI providers down", effect: "No AI at all: answers become exact quoted passages." },
  retrieval_slow: { label: "Document search slow (+3 s)", effect: "Search takes 3 seconds longer; the stage line says so." },
  embeddings_down: { label: "Embedding service down", effect: "Semantic search off; keyword search carries on alone." },
  routing_down: { label: "Routing delivery failing", effect: "New cases are saved, retried with backoff, then dead-lettered to the helpdesk." },
  redis_down: { label: "Redis down", effect: "Rate limits, locks and breakers fall back to in-memory." },
  traffic_spike: { label: "Traffic spike (simulated)", effect: "Admission control queues new questions and serves top answers. No real load is sent." },
};

/** Active flags for this session on a demo campus (flags expire after 10 minutes). */
export async function getChaos(campusId: string, isDemo: boolean, sessionId: string | null): Promise<ChaosFlags> {
  if (!isDemo || !sessionId) return {};
  const { data, error } = await serviceClient()
    .from("feature_flags")
    .select("key, expires_at")
    .eq("campus_id", campusId)
    .eq("session_id", sessionId)
    .gt("expires_at", new Date().toISOString());
  if (error || !data) return {};
  const out: ChaosFlags = {};
  for (const r of data) if ((CHAOS_KEYS as readonly string[]).includes(r.key)) out[r.key as ChaosKey] = true;
  return out;
}

export async function listChaos(campusId: string, sessionId: string): Promise<{ key: ChaosKey; expiresAt: string }[]> {
  const { data } = await serviceClient()
    .from("feature_flags")
    .select("key, expires_at")
    .eq("campus_id", campusId)
    .eq("session_id", sessionId)
    .gt("expires_at", new Date().toISOString());
  return (data ?? []).map((r) => ({ key: r.key as ChaosKey, expiresAt: r.expires_at }));
}

export async function setChaos(campusId: string, sessionId: string, key: ChaosKey, on: boolean, now = new Date()) {
  const sb = serviceClient();
  if (on) {
    await sb.from("feature_flags").upsert(
      { campus_id: campusId, session_id: sessionId, key, value: true, expires_at: new Date(now.getTime() + CHAOS_TTL_MS).toISOString() },
      { onConflict: "campus_id,session_id,key" },
    );
  } else {
    await sb.from("feature_flags").delete().eq("campus_id", campusId).eq("session_id", sessionId).eq("key", key);
  }
}

export async function clearChaos(campusId: string, sessionId: string) {
  await serviceClient().from("feature_flags").delete().eq("campus_id", campusId).eq("session_id", sessionId);
}
