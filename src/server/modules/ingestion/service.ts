import "server-only";
import { createHash, randomBytes } from "node:crypto";
import { serviceClient } from "@/server/platform/supabase";
import { getCampus, getDepartments, invalidateCampus, type Campus } from "@/server/platform/campus";
import { ask } from "@/server/modules/answer/pipeline";
import { invalidateDocs } from "@/server/modules/cache/service";
import { writeAudit } from "@/server/modules/audit/service";
import { chunkMarkdown } from "./chunk";
import { IngestError } from "./errors";
import { scan, type ScanWarning } from "./scan";

export { IngestError } from "./errors";
export { extractText, MAX_BYTES } from "./parse";
export type { ScanWarning } from "./scan";

export type IngestInput = {
  campus: string;
  uploaderId: string;
  uploaderRole?: string;
  title: string;
  departmentSlug: string;
  text: string;
  effectiveFrom: string | null;
  effectiveTo?: string | null;
  reviewDue?: string | null;
  supersedesDocumentId?: string | null;
  slug?: string;
  topicKey?: string;
  visibility?: "public" | "staff";
  filename?: string;
};

export type IngestResult = {
  documentId: string;
  versionId: string;
  version: number;
  title: string;
  status: "draft";
  chunks: number;
  embedded: number;
  warnings: ScanWarning[];
};

const MIN_CHARS = 40;
const MAX_CHUNKS = 200;
const sha256 = (s: string) => createHash("sha256").update(s).digest("hex");
const slugify = (s: string, sep = "-") => s.toLowerCase().replace(/[^a-z0-9]+/g, sep).replace(new RegExp(`^${sep}+|${sep}+$`, "g"), "").slice(0, 60) || "document";

async function campusOr404(slug: string): Promise<Campus> {
  const c = await getCampus(slug);
  if (!c) throw new IngestError(404, "campus", "Unknown campus.");
  return c;
}

/**
 * Text → draft version: validate dates → sha256 dedupe → chunk → embed (gte-small Edge Function; keyword-only if it
 * fails) → scan warnings. Nothing here is visible to students: only `approve` (by someone else) publishes.
 */
export async function ingest(input: IngestInput): Promise<IngestResult> {
  const campus = await campusOr404(input.campus);
  const sb = serviceClient();
  const raw = input.text;
  const text = raw.replace(/\r\n?/g, "\n").replace(/^\uFEFF/, "").trim();
  const title = input.title.trim();
  if (!title) throw new IngestError(422, "title", "Give the document a title.");
  if (text.length < MIN_CHARS) throw new IngestError(422, "no_text", "There's almost no text to index. Paste the full notice, or upload the file.");
  if (input.effectiveTo && input.effectiveFrom && input.effectiveTo < input.effectiveFrom)
    throw new IngestError(422, "dates", "The end date must be on or after the effective date.");
  if (input.reviewDue && input.effectiveFrom && input.reviewDue < input.effectiveFrom)
    throw new IngestError(422, "dates", "Review date must be after the effective date.");

  // dedupe on the exact bytes a previous upload stored (raw or normalised)
  const hashes = [...new Set([sha256(raw), sha256(text)])];
  const { data: dup } = await sb
    .from("document_versions")
    .select("version, documents(title)")
    .eq("campus_id", campus.id)
    .in("content_sha256", hashes)
    .neq("status", "rejected")
    .limit(1)
    .maybeSingle();
  if (dup) {
    const t = (dup as unknown as { documents: { title: string } | null }).documents?.title ?? "another document";
    throw new IngestError(409, "duplicate", `Already uploaded as v${dup.version} of ${t}.`);
  }

  const depts = await getDepartments(campus);
  const dept = depts.find((d) => d.slug === input.departmentSlug) ?? depts.find((d) => d.isDefault);
  if (!dept?.id) throw new IngestError(422, "department", "Pick the office that owns this document.");

  let documentId: string;
  let version = 1;
  let supersedesVersionId: string | null = null;
  let createdDoc = false;
  let docTitle = title;
  if (input.supersedesDocumentId) {
    const { data: doc } = await sb.from("documents").select("id, title").eq("campus_id", campus.id).eq("id", input.supersedesDocumentId).maybeSingle();
    if (!doc) throw new IngestError(404, "supersedes", "The document you're replacing wasn't found on this campus.");
    const { data: versions } = await sb
      .from("document_versions")
      .select("id, version, status, effective_from")
      .eq("campus_id", campus.id)
      .eq("document_id", doc.id)
      .order("version", { ascending: false });
    const pending = (versions ?? []).find((v) => v.status === "draft");
    if (pending) throw new IngestError(409, "pending_draft", `v${pending.version} of ${doc.title} is already waiting for approval. Approve or withdraw it first.`);
    const live = (versions ?? []).find((v) => v.status === "approved");
    if (live?.effective_from && input.effectiveFrom && input.effectiveFrom <= live.effective_from)
      throw new IngestError(422, "dates", `The new version must take effect after the current one (v${live.version}, effective ${live.effective_from}).`);
    documentId = doc.id;
    docTitle = doc.title;
    version = (versions?.[0]?.version ?? 0) + 1;
    supersedesVersionId = live?.id ?? null;
  } else {
    const slug = input.slug ?? `${slugify(title)}-${randomBytes(3).toString("hex")}`;
    const { data: doc, error } = await sb
      .from("documents")
      .insert({
        campus_id: campus.id, slug, title, office: dept.name, owner_department_id: dept.id,
        topic_key: input.topicKey ?? slugify(title, "_"), visibility: input.visibility ?? "public", doc_type: "notice",
      })
      .select("id")
      .single();
    if (error || !doc) throw new IngestError(500, "db", "Couldn't save the document. Please try again.");
    documentId = doc.id;
    createdDoc = true;
  }

  const warnings = scan(text);
  const { data: ver, error: verErr } = await sb
    .from("document_versions")
    .insert({
      campus_id: campus.id, document_id: documentId, version, status: "draft",
      effective_from: input.effectiveFrom, effective_to: input.effectiveTo ?? null, review_due: input.reviewDue ?? null,
      supersedes_version_id: supersedesVersionId, content: text, content_sha256: sha256(text), uploaded_by: input.uploaderId,
      file_path: input.filename ?? null, warnings,
    })
    .select("id")
    .single();
  if (verErr || !ver) {
    if (createdDoc) await sb.from("documents").delete().eq("id", documentId);
    if (verErr?.code === "23505") throw new IngestError(409, "duplicate", "This exact text was uploaded a moment ago.");
    throw new IngestError(500, "db", "Couldn't save the document version. Please try again.");
  }

  const chunks = chunkMarkdown(docTitle, text).slice(0, MAX_CHUNKS);
  const vectors = await embedPassages(chunks.map((c) => `${c.heading}\n${c.content}`));
  const embedded = vectors.filter(Boolean).length;
  const { error: chErr } = await sb.from("chunks").insert(
    chunks.map((c, i) => ({
      campus_id: campus.id, document_version_id: ver.id, ord: c.ord, heading: c.heading, content: c.content,
      embedding: vectors[i] ? JSON.stringify(vectors[i]) : null, embedding_model: vectors[i] ? "gte-small" : null,
    })),
  );
  if (chErr) {
    await sb.from("document_versions").delete().eq("id", ver.id);
    if (createdDoc) await sb.from("documents").delete().eq("id", documentId);
    throw new IngestError(500, "index", "Couldn't index the document. Please try again.");
  }

  await writeAudit(campus.id, "document.uploaded", { id: input.uploaderId, role: input.uploaderRole ?? "doc_owner" }, { type: "document_version", id: ver.id }, {
    title: docTitle, version, chunks: chunks.length, embedded, warnings: warnings.map((w) => w.kind), supersedes: supersedesVersionId,
  });
  return { documentId, versionId: ver.id, version, title: docTitle, status: "draft", chunks: chunks.length, embedded, warnings };
}

/**
 * gte-small passage embeddings through the `embed` Edge Function, 4 at a time. The first failure switches the rest of
 * this upload to keyword-only (null) rather than stalling the owner on a cold or broken function.
 */
async function embedPassages(texts: string[]): Promise<(number[] | null)[]> {
  const out: (number[] | null)[] = texts.map(() => null);
  let broken = false;
  const one = async (i: number) => {
    if (broken) return;
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 8000);
    try {
      const res = await fetch(`${process.env.NEXT_PUBLIC_SUPABASE_URL}/functions/v1/embed`, {
        method: "POST",
        headers: { "content-type": "application/json", authorization: `Bearer ${process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY}` },
        body: JSON.stringify({ text: texts[i] }),
        signal: ctrl.signal,
      });
      if (!res.ok) throw new Error(`embed ${res.status}`);
      const { embedding } = (await res.json()) as { embedding: number[] };
      if (!Array.isArray(embedding) || embedding.length !== 384) throw new Error("bad embedding");
      out[i] = embedding;
    } catch {
      broken = true;
    } finally {
      clearTimeout(timer);
    }
  };
  for (let i = 0; i < texts.length; i += 4) await Promise.all(texts.slice(i, i + 4).map((_, k) => one(i + k)));
  return broken ? texts.map(() => null) : out; // all-or-nothing keeps one document's chunks on one search path
}

export type ApproveResult = { documentId: string; version: number; title: string; affectedQuestions: string[] };

/**
 * Maker-checker publish. The approver must not be the uploader (checked here for a clear message and again inside
 * `publish_version`). Publishing closes the superseded version, bumps corpus_version, and drops cached answers that
 * cited this document or any document on the same topic. Re-warm the returned questions with `rewarm` in `after()`.
 */
export async function approve(p: { campus: string; versionId: string; approverId: string; approverRole?: string; isAdmin?: boolean }): Promise<ApproveResult> {
  const campus = await campusOr404(p.campus);
  const sb = serviceClient();
  const { data: v } = await sb
    .from("document_versions")
    .select("id, document_id, version, status, uploaded_by, row_version, supersedes_version_id, documents(title, topic_key)")
    .eq("campus_id", campus.id)
    .eq("id", p.versionId)
    .maybeSingle();
  if (!v) throw new IngestError(404, "not_found", "That document version wasn't found on this campus.");
  const doc = (v as unknown as { documents: { title: string; topic_key: string } }).documents;
  if (v.status !== "draft") throw new IngestError(409, "not_draft", `v${v.version} of ${doc.title} is already ${v.status}.`);
  if (v.uploaded_by && v.uploaded_by === p.approverId)
    throw new IngestError(403, "maker_checker", "You uploaded this version, so someone else must approve it. This is the maker-checker rule: no one publishes their own change.");
  if (p.isAdmin === false) throw new IngestError(403, "not_admin", "Only a campus admin can publish a document. It's waiting in their approval list.");

  // remembered in the audit row so "Reset demo" can reopen the superseded version exactly as it was
  const { data: prev } = v.supersedes_version_id
    ? await sb.from("document_versions").select("effective_to").eq("id", v.supersedes_version_id).maybeSingle()
    : { data: null };
  const { error } = await sb.rpc("publish_version", { p_version: v.id, p_approver: p.approverId, p_expected_row_version: v.row_version });
  if (error) {
    if (/maker-checker/.test(error.message)) throw new IngestError(403, "maker_checker", "You uploaded this version, so someone else must approve it.");
    if (/stale edit/.test(error.message)) throw new IngestError(409, "stale", "Someone changed this version a moment ago. Reload and check it again.");
    if (error.code === "23P01" || /dv_no_overlap/.test(error.message)) throw new IngestError(409, "overlap", "Its dates overlap another approved version of this document. Change the effective date.");
    if (error.code === "23514") throw new IngestError(409, "dates", "The version it replaces starts on or after this one. Change the effective date.");
    throw new IngestError(500, "publish", "Publishing failed. Please try again.");
  }
  invalidateCampus(campus.slug);

  const { data: sameTopic } = await sb.from("documents").select("id").eq("campus_id", campus.id).eq("topic_key", doc.topic_key);
  const docIds = [...new Set([v.document_id, ...(sameTopic ?? []).map((d) => d.id)])];
  const affectedQuestions = await invalidateDocs(campus.id, docIds);

  await writeAudit(campus.id, "document.approved", { id: p.approverId, role: p.approverRole ?? "campus_admin" }, { type: "document_version", id: v.id }, {
    title: doc.title, version: v.version, supersedes: v.supersedes_version_id, prev_effective_to: prev?.effective_to ?? null, cache_invalidated: affectedQuestions.length,
  });
  return { documentId: v.document_id, version: v.version, title: doc.title, affectedQuestions };
}

/** Re-ask invalidated questions so the next student gets a fresh cached answer. Best effort; run inside `after()`. */
export async function rewarm(campus: string, questions: string[]): Promise<number> {
  let n = 0;
  for (const text of questions.slice(0, 10)) {
    try {
      await ask({ campus, text, sessionId: "system-rewarm" });
      n++;
    } catch {
      /* next student computes it instead */
    }
  }
  return n;
}
