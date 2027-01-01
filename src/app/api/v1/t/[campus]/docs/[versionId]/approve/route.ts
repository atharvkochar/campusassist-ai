import { after } from "next/server";
import { withApi, problem } from "@/server/gateway/withApi";
import { viewerFor } from "@/server/auth/session";
import { approve, IngestError, rewarm } from "@/server/modules/ingestion/service";

export const maxDuration = 60;

/** Maker-checker approve: a campus admin who is not the uploader publishes the draft; invalidated answers re-warm after the response. */
export const POST = withApi(async (ctx, params) => {
  const campus = ctx.campus!;
  const who = await viewerFor(campus.slug, ["doc_owner", "campus_admin"]);
  if (!who.ok) return problem(who.reason === "signed_out" ? 401 : 403, "Not allowed", "Sign in as a campus admin to approve documents.");
  try {
    const r = await approve({ campus: campus.slug, versionId: params.versionId, approverId: who.viewer.userId, approverRole: "campus_admin", isAdmin: who.memberships.some((m) => m.role === "campus_admin") });
    if (r.affectedQuestions.length) after(() => rewarm(campus.slug, r.affectedQuestions).then(() => undefined));
    return Response.json(r, { headers: { "cache-control": "no-store" } });
  } catch (e) {
    if (e instanceof IngestError) return problem(e.status, e.code, e.message);
    throw e;
  }
});
