import { NextResponse } from "next/server";
import { z } from "zod";
import { withApi } from "@/server/gateway/withApi";
import { getChaos } from "@/server/platform/chaos";
import { traceId } from "@/server/platform/ids";
import { createCase, listCasesForSession } from "@/server/modules/routing/service";

const Body = z.object({
  answerId: z.string().max(40).optional(),
  question: z.string().trim().min(2, "Type your question first.").max(1000, "Please keep it under 1000 characters."),
  departmentSlug: z.string().min(1, "Pick an office.").max(40),
  rollNo: z.string().trim().max(20, "Roll number is at most 20 characters.").optional(),
  consent: z.literal(true, { error: "Tick the box to let us send your question to the office." }),
});

/** Send a question to an office (Option B). Idempotent on the Idempotency-Key header, per session. */
export const POST = withApi(
  async (ctx) => {
    const campus = ctx.campus!;
    const body = await ctx.json(Body);
    const key = ctx.req.headers.get("idempotency-key");
    const created = await createCase({
      campus,
      departmentSlug: body.departmentSlug,
      question: body.question,
      answerId: body.answerId,
      rollNo: body.rollNo,
      consent: body.consent,
      sessionId: ctx.sessionId,
      idempotencyKey: key && /^[\w-]{8,80}$/.test(key) ? key : traceId(),
      chaos: await getChaos(campus.id, campus.isDemo, ctx.sessionId),
    });
    return NextResponse.json(created, { status: 201, headers: { "cache-control": "no-store" } });
  },
  { limit: { session: 5, campus: 200 }, scope: "cases" },
);

/** This device's cases (by the anonymous session cookie). */
export const GET = withApi(async (ctx) => {
  const cases = await listCasesForSession(ctx.campus!, ctx.newSession ? "" : ctx.sessionId);
  return NextResponse.json({ cases }, { headers: { "cache-control": "no-store" } });
});
