import { NextResponse } from "next/server";
import { z } from "zod";
import { withApi, problem } from "@/server/gateway/withApi";
import { viewerFor } from "@/server/auth/session";
import { userClient } from "@/server/platform/supabase";
import { reassign, reply, resolve, revealRoll, startWork } from "@/server/modules/routing/service";

const Reply = z.object({ text: z.string().trim().min(2, "Write a reply first.").max(4000, "Keep the reply under 4000 characters.") });
const Reassign = z.object({
  departmentSlug: z.string().min(1, "Pick an office.").max(40),
  reason: z.string().trim().min(3, "Say why this belongs to another office.").max(500),
});

/** Staff actions on a case: start | reply | reassign | resolve | reveal (roll number, audited). RLS decides access. */
export const POST = withApi(async (ctx, { campus: slug, id, action }) => {
  const v = await viewerFor(slug, ["staff", "campus_admin"]);
  if (!v.ok) {
    return v.reason === "signed_out"
      ? problem(401, "Signed out", "Your session ended. Sign in again from the home page.")
      : problem(403, "Forbidden", "You don't have staff access on this campus.");
  }
  const role = v.memberships.find((m) => m.role === "staff")?.role ?? v.memberships[0].role;
  const c = { campus: v.campus, ticketId: id, actor: { id: v.viewer.userId, name: v.viewer.name, role }, sb: await userClient() };
  switch (action) {
    case "start":
      await startWork(c);
      break;
    case "reply":
      await reply(c, (await ctx.json(Reply)).text);
      break;
    case "reassign": {
      const b = await ctx.json(Reassign);
      await reassign(c, b.departmentSlug, b.reason);
      break;
    }
    case "resolve":
      await resolve(c);
      break;
    case "reveal":
      return NextResponse.json({ rollNo: await revealRoll(c) }, { headers: { "cache-control": "no-store" } });
    default:
      return problem(404, "Not found", "Unknown action.");
  }
  return NextResponse.json({ ok: true }, { headers: { "cache-control": "no-store" } });
});
