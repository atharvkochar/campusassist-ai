import { NextResponse } from "next/server";
import { withApi } from "@/server/gateway/withApi";
import { topQuestions } from "@/server/modules/cache/top";


// not rate limited: this is what students see when everything else is busy
export const GET = withApi(async (ctx) => NextResponse.json({ top: await topQuestions(ctx.campus!) }, { headers: { "cache-control": "public, max-age=30" } }));
