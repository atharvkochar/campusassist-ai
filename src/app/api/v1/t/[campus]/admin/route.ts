import { z } from "zod";
import { withApi, problem } from "@/server/gateway/withApi";
import { viewerFor } from "@/server/auth/session";
import { CHAOS_KEYS, CHAOS_LABELS, clearChaos, listChaos, setChaos } from "@/server/platform/chaos";
import { writeAudit } from "@/server/modules/audit/service";
import { demoReset, health, isolationSelfTest, simulateTamper, verifyChain } from "@/server/modules/admin/service";

export const maxDuration = 30;

const ADMIN = ["campus_admin", "ops_admin"] as const;
const noStore = { "cache-control": "no-store" };

/** Health snapshot for the admin console (polled every 10 s while the tab is visible). */
export const GET = withApi(async (ctx) => {
  const campus = ctx.campus!;
  const who = await viewerFor(campus.slug, [...ADMIN]);
  if (!who.ok) return problem(who.reason === "signed_out" ? 401 : 403, "Not allowed", "Sign in as a campus admin to see health.");
  return Response.json(await health(campus.id, ctx.sessionId), { headers: noStore });
});

const Body = z.discriminatedUnion("op", [
  z.object({ op: z.literal("chaos"), key: z.enum(CHAOS_KEYS), on: z.boolean() }),
  z.object({ op: z.literal("chaos_reset") }),
  z.object({ op: z.literal("verify") }),
  z.object({ op: z.literal("tamper") }),
  z.object({ op: z.literal("isolation") }),
  z.object({ op: z.literal("reset") }),
]);

/**
 * Admin actions. Chaos switches are keyed by the caller's anonymous `ca_sid` cookie, so they only change what this
 * browser sees, expire after 10 minutes, and work only on the demo campus. Because of that narrow blast radius they
 * are open to anyone on the demo campus (the /demo split view needs no sign-in); everything else needs an admin.
 */
export const POST = withApi(
  async (ctx) => {
    const campus = ctx.campus!;
    const body = await ctx.json(Body);
    const who = await viewerFor(campus.slug, [...ADMIN]);
    const actor = who.ok
      ? { id: who.viewer.userId, role: who.memberships[0].role }
      : { id: `session:${ctx.sessionId.slice(-8)}`, role: "demo_visitor" };

    if (body.op === "chaos" || body.op === "chaos_reset") {
      if (!campus.isDemo) return problem(403, "Not a demo campus", `Simulations only run on the demo campus. ${campus.shortName} is read-only.`);
      if (body.op === "chaos") {
        await setChaos(campus.id, ctx.sessionId, body.key, body.on);
        await writeAudit(campus.id, body.on ? "chaos.enabled" : "chaos.disabled", actor, { type: "chaos", id: body.key }, { label: CHAOS_LABELS[body.key].label, session: ctx.sessionId.slice(-8) });
      } else {
        await clearChaos(campus.id, ctx.sessionId);
        await writeAudit(campus.id, "chaos.reset", actor, { type: "chaos", id: "all" }, { session: ctx.sessionId.slice(-8) });
      }
      return Response.json({ flags: await listChaos(campus.id, ctx.sessionId) }, { headers: noStore });
    }

    if (!who.ok) return problem(who.reason === "signed_out" ? 401 : 403, "Not allowed", "Sign in as a campus admin for this action.");
    switch (body.op) {
      case "verify": {
        const r = await verifyChain(campus.id);
        await writeAudit(campus.id, "audit.verified", actor, { type: "audit_chain", id: campus.slug }, { ok: r.ok, checked: r.checked });
        return Response.json(r, { headers: noStore });
      }
      case "tamper": {
        try {
          const r = await simulateTamper(campus.id);
          await writeAudit(campus.id, "audit.tamper_demo", actor, { type: "audit_chain_shadow", id: campus.slug }, { detected: !r.ok, first_bad_seq: r.firstBadSeq });
          return Response.json(r, { headers: noStore });
        } catch (e) {
          console.error(`[${ctx.requestId}] tamper demo`, e);
          return problem(503, "Tamper demo unavailable", "The tamper demo couldn't run. The real audit chain was not touched.", { request_id: ctx.requestId });
        }
      }
      case "isolation": {
        const r = await isolationSelfTest();
        await writeAudit(campus.id, "isolation.self_test", actor, { type: "campus", id: "riverside" }, { ok: r.ok, probes: r.probes.map((p) => `${p.probe}: ${p.detail}`) });
        return Response.json(r, { headers: noStore });
      }
      case "reset": {
        if (!campus.isDemo) return problem(403, "Not a demo campus", `Only the demo campus can be reset. ${campus.shortName} is read-only.`);
        return Response.json(await demoReset(campus.slug, ctx.sessionId, actor), { headers: noStore });
      }
    }
  },
  { limit: { session: 60, campus: 600 } },
);
