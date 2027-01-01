import "server-only";
import { serviceClient } from "@/server/platform/supabase";

/** Append to the campus's tamper-evident hash chain. Never throws: audit failure must not break the user's action. */
export async function writeAudit(
  campusId: string,
  action: string,
  actor: { id: string; role: string },
  target?: { type: string; id: string },
  data: Record<string, unknown> = {},
): Promise<void> {
  try {
    await serviceClient().rpc("write_audit", {
      p_campus: campusId, p_actor: actor.id, p_role: actor.role, p_action: action,
      p_target_type: target?.type ?? null, p_target_id: target?.id ?? null, p_data: data,
    });
  } catch {
    /* logged by request_events; never blocks */
  }
}

export async function telemetry(row: { campus_id?: string; route: string; outcome?: string; mode?: string; latency_ms?: number; cache_hit?: boolean }) {
  try {
    await serviceClient().from("request_events").insert(row);
  } catch {
    /* best effort */
  }
}

export async function providerCalls(campusId: string, attempts: { provider: string; ok: boolean; status: string; latencyMs: number }[]) {
  if (!attempts.length) return;
  try {
    await serviceClient().from("provider_calls").insert(attempts.map((a) => ({ campus_id: campusId, provider: a.provider, ok: a.ok, status: a.status, latency_ms: a.latencyMs })));
  } catch {
    /* best effort */
  }
}
