import { withApi, problem } from "@/server/gateway/withApi";
import { viewerFor } from "@/server/auth/session";
import { getDepartments } from "@/server/platform/campus";
import { extractText, ingest, IngestError, MAX_BYTES } from "@/server/modules/ingestion/service";

export const maxDuration = 60;

const DATE = /^\d{4}-\d{2}-\d{2}$/;
const str = (f: FormData, k: string) => {
  const v = f.get(k);
  return typeof v === "string" && v.trim() ? v.trim() : null;
};

/** Upload a file (.pdf/.md/.txt ≤ 10 MB) or pasted text → draft version waiting for maker-checker approval. */
export const POST = withApi(
  async (ctx) => {
    const campus = ctx.campus!;
    const who = await viewerFor(campus.slug, ["doc_owner", "campus_admin"]);
    if (!who.ok) return problem(who.reason === "signed_out" ? 401 : 403, "Not allowed", "Sign in as a document owner or campus admin to upload documents.");

    const len = Number(ctx.req.headers.get("content-length") ?? "0");
    if (len > MAX_BYTES + 64 * 1024) return problem(413, "Too large", "That file is over 10 MB. Upload a smaller file, or paste the text.");
    let form: FormData;
    try {
      form = await ctx.req.formData();
    } catch {
      return problem(400, "Bad form", "The upload didn't arrive in one piece. Please try again.");
    }

    try {
      const file = form.get("file");
      let text = str(form, "text") ?? "";
      let filename: string | undefined;
      if (file && typeof file !== "string" && file.size > 0) {
        if (file.size > MAX_BYTES) throw new IngestError(413, "too_large", "That file is over 10 MB. Upload a smaller file, or paste the text.");
        filename = file.name;
        text = await extractText(new Uint8Array(await file.arrayBuffer()), file.name);
      }
      const dates = ["effectiveFrom", "effectiveTo", "reviewDue"].map((k) => str(form, k));
      if (dates.some((d) => d && !DATE.test(d))) throw new IngestError(422, "dates", "Use dates in the date picker format.");
      const [effectiveFrom, effectiveTo, reviewDue] = dates;
      if (!effectiveFrom) throw new IngestError(422, "dates", "Add the date this document takes effect.");

      const depts = await getDepartments(campus);
      const mine = who.memberships.find((m) => m.departmentId)?.departmentId;
      const departmentSlug = str(form, "department") ?? depts.find((d) => d.id === mine)?.slug ?? "helpdesk";
      const role = who.memberships.find((m) => m.role === "doc_owner")?.role ?? who.memberships[0].role;

      const r = await ingest({
        campus: campus.slug, uploaderId: who.viewer.userId, uploaderRole: role, title: str(form, "title") ?? "", departmentSlug,
        text, effectiveFrom, effectiveTo, reviewDue, supersedesDocumentId: str(form, "supersedes"),
        visibility: str(form, "visibility") === "staff" ? "staff" : "public", filename,
      });
      return Response.json(r, { status: 201, headers: { "cache-control": "no-store" } });
    } catch (e) {
      if (e instanceof IngestError) return problem(e.status, e.code, e.message);
      throw e;
    }
  },
  { limit: { session: 20, campus: 300 } },
);
