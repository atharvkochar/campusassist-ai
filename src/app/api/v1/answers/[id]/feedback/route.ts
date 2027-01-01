import { NextResponse } from "next/server";
import { z } from "zod";
import { withApi, problem } from "@/server/gateway/withApi";
import { serviceClient } from "@/server/platform/supabase";

const Body = z.object({ helpful: z.boolean(), note: z.string().max(500).optional() });

export const POST = withApi(
  async (ctx, { id }) => {
    if (!/^[0-9a-z]{26}$/.test(id ?? "")) return problem(404, "Not found", "That answer link isn't valid.");
    const body = await ctx.json(Body);
    const sb = serviceClient();
    const { data } = await sb.from("answers").select("campus_id").eq("id", id).maybeSingle();
    if (!data) return problem(404, "Not found", "That answer doesn't exist.");
    await sb.from("feedback").insert({ campus_id: data.campus_id, answer_id: id, helpful: body.helpful, note: body.note ?? null });
    return NextResponse.json({ ok: true }, { status: 201 });
  },
  { limit: { session: 30, campus: 600 } },
);
