import { z } from "zod";
import { withApi, problem } from "@/server/gateway/withApi";
import { ask } from "@/server/modules/answer/pipeline";
import type { Answer, StreamEvent } from "@/server/modules/answer/contract";
import { getChaos } from "@/server/platform/chaos";
import { redis } from "@/server/platform/redis";
import { serviceClient } from "@/server/platform/supabase";
import { topQuestions } from "@/server/modules/cache/top";

export const maxDuration = 20;

const Body = z.object({
  text: z.string().trim().min(2, "Type a question first.").max(1000, "That's a long one. Please keep it under 1000 characters."),
  history: z.array(z.string().max(1000)).max(6).optional(),
});

const enc = new TextEncoder();
const frame = (e: StreamEvent) => enc.encode(`event: ${e.event}\ndata: ${JSON.stringify(e.data)}\n\n`);

export const POST = withApi(
  async (ctx) => {
    const campus = ctx.campus!;
    const body = await ctx.json(Body);

    const chaos = await getChaos(campus.id, campus.isDemo, ctx.sessionId);
    if (chaos.traffic_spike) {
      return problem(429, "Busy", "Lots of students are asking right now. Here are answers to the most common questions. Try yours again in a minute.", { top: await topQuestions(campus) }, { "retry-after": "20" });
    }

    // idempotent retry (same key → same answer, no second LLM call)
    const idem = ctx.req.headers.get("idempotency-key");
    const idemKey = idem && /^[\w-]{8,80}$/.test(idem) ? `idem:ask:${campus.id}:${ctx.sessionId}:${idem}` : null;
    const prior = idemKey ? await redis.get(idemKey) : null;
    if (prior) {
      const { data } = await serviceClient().from("answers").select("payload").eq("id", prior).maybeSingle();
      if (data) return sse(async (emit) => emit({ event: "done", data: data.payload as Answer }));
    }

    return sse(async (emit) => {
      const answer = await ask({ campus: campus.slug, text: body.text, history: body.history, sessionId: ctx.sessionId, headers: ctx.req.headers, emit, deadlineAt: ctx.deadlineAt });
      if (idemKey) await redis.set(idemKey, answer.answerId, 10 * 60_000);
    });
  },
  { limit: { session: 20, campus: 600 } },
);

function sse(run: (emit: (e: StreamEvent) => void) => Promise<void>): Response {
  const stream = new ReadableStream({
    async start(controller) {
      const emit = (e: StreamEvent) => {
        try {
          controller.enqueue(frame(e));
        } catch {
          /* client went away; the answer is still persisted and can be fetched by id */
        }
      };
      try {
        await run(emit);
      } catch (e) {
        const status = (e as { status?: number }).status ?? 500;
        emit({ event: "error", data: { title: "Answer failed", userMessage: (e as { userMessage?: string }).userMessage ?? "Something went wrong while answering. Please try again.", status } });
        if (status >= 500) console.error(e);
      } finally {
        controller.close();
      }
    },
  });
  return new Response(stream, { headers: { "content-type": "text/event-stream; charset=utf-8", "cache-control": "no-store, no-transform", "x-accel-buffering": "no" } });
}
