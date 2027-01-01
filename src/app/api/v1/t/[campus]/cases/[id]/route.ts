import { NextResponse } from "next/server";
import { withApi, problem } from "@/server/gateway/withApi";
import { getCaseForSession, scheduleDrain } from "@/server/modules/routing/service";

/** One case, only for the session that created it. Polled by the student case page. */
export const GET = withApi(async (ctx, { id }) => {
  const c = ctx.newSession ? null : await getCaseForSession(ctx.campus!, id, ctx.sessionId);
  if (!c) return problem(404, "Not found", "We couldn't find this case on this device.");
  // still on its way: nudge the outbox (cheap; backoff decides whether anything is ready)
  if (c.status === "submitted" || c.status === "retrying") scheduleDrain();
  return NextResponse.json(c, { headers: { "cache-control": "no-store" } });
});
