import { NextResponse } from "next/server";
import { withApi, problem } from "@/server/gateway/withApi";
import { serviceClient } from "@/server/platform/supabase";


/** A persisted answer, exactly as the student saw it (reconnect after a dropped stream, and the /a/[id] share page). */
export const GET = withApi(async (_ctx, { id }) => {
  if (!/^[0-9a-z]{26}$/.test(id ?? "")) return problem(404, "Not found", "That answer link isn't valid.");
  const { data } = await serviceClient().from("answers").select("payload").eq("id", id).maybeSingle();
  if (!data) return problem(404, "Not found", "That answer doesn't exist or has been removed.");
  return NextResponse.json(data.payload, { headers: { "cache-control": "private, max-age=60" } });
});
