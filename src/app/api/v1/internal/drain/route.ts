import { createHash, timingSafeEqual } from "node:crypto";
import { NextResponse } from "next/server";
import { withApi, problem } from "@/server/gateway/withApi";
import { env } from "@/server/platform/env";
import { drain } from "@/server/modules/routing/service";

export const maxDuration = 30;

const digest = (s: string) => createHash("sha256").update(s).digest();

/** Outbox drain for pg_cron/pg_net and the admin "Retry now". Requires `x-drain-secret`. */
const handler = withApi(async (ctx) => {
  const given = ctx.req.headers.get("x-drain-secret") ?? "";
  if (!given || !timingSafeEqual(digest(given), digest(env().DRAIN_SECRET))) return problem(401, "Unauthorized", "Missing or wrong drain secret.");
  return NextResponse.json(await drain(20), { headers: { "cache-control": "no-store" } });
});

export const POST = handler;
export const GET = handler;
