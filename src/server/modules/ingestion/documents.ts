import "server-only";
import { serviceClient } from "@/server/platform/supabase";
import { addDays } from "@/server/platform/clock";
import type { ScanWarning } from "./scan";

export type DocFlag = "live" | "scheduled" | "expired" | "superseded" | "expiring" | "review_overdue" | "conflict" | "undated" | "draft" | "rejected" | "archived";

export type VersionRow = {
  id: string;
  documentId: string;
  version: number;
  status: "draft" | "approved" | "archived" | "rejected";
  effectiveFrom: string | null;
  effectiveTo: string | null;
  reviewDue: string | null;
  supersedesVersionId: string | null;
  uploadedBy: string | null;
  uploaderName: string | null;
  approvedBy: string | null;
  approvedAt: string | null;
  createdAt: string;
  rowVersion: number;
  warnings: ScanWarning[];
};

export type DocRow = {
  id: string;
  slug: string;
  title: string;
  office: string;
  topicKey: string;
  visibility: "public" | "staff";
  departmentId: string;
  current: VersionRow | null; // the version students get today (or the latest approved one)
  versions: VersionRow[]; // newest first
  flags: DocFlag[];
  conflictsWith: string[]; // titles
};

const EXPIRING_DAYS = 14;

/** Lifecycle flags for one approved version on IST date `today`. Pure; shared by the documents page and health. */
export function versionFlags(v: Pick<VersionRow, "status" | "effectiveFrom" | "effectiveTo" | "reviewDue">, today: string, superseded: boolean): DocFlag[] {
  if (v.status !== "approved") return [v.status];
  const out: DocFlag[] = [];
  if (v.effectiveFrom && v.effectiveFrom > today) out.push("scheduled");
  else if (v.effectiveTo && v.effectiveTo < today) out.push(superseded ? "superseded" : "expired");
  else {
    out.push("live");
    if (v.effectiveTo && v.effectiveTo <= addDays(today, EXPIRING_DAYS)) out.push("expiring");
    if (v.reviewDue && v.reviewDue < today) out.push("review_overdue");
    if (!v.effectiveFrom) out.push("undated");
  }
  return out;
}

/** Every document on the campus with its versions and lifecycle flags (service client, explicit campus filter). */
export async function listDocuments(campusId: string, today: string): Promise<DocRow[]> {
  const sb = serviceClient();
  const [{ data: docs }, { data: vers }, { data: people }] = await Promise.all([
    sb.from("documents").select("id, slug, title, office, topic_key, visibility, owner_department_id").eq("campus_id", campusId).order("title"),
    sb
      .from("document_versions")
      .select("id, document_id, version, status, effective_from, effective_to, review_due, supersedes_version_id, uploaded_by, approved_by, approved_at, created_at, row_version, warnings")
      .eq("campus_id", campusId)
      .order("version", { ascending: false }),
    sb.from("memberships").select("user_id, display_name").eq("campus_id", campusId),
  ]);
  const names = new Map((people ?? []).map((p) => [p.user_id as string, p.display_name as string | null]));
  const supersededIds = new Set((vers ?? []).filter((v) => v.status === "approved" && v.supersedes_version_id).map((v) => v.supersedes_version_id as string));

  const rows: DocRow[] = (docs ?? []).map((d) => {
    const versions: VersionRow[] = (vers ?? [])
      .filter((v) => v.document_id === d.id)
      .map((v) => ({
        id: v.id, documentId: v.document_id, version: v.version, status: v.status, effectiveFrom: v.effective_from, effectiveTo: v.effective_to,
        reviewDue: v.review_due, supersedesVersionId: v.supersedes_version_id, uploadedBy: v.uploaded_by,
        uploaderName: v.uploaded_by ? names.get(v.uploaded_by) ?? null : null, approvedBy: v.approved_by, approvedAt: v.approved_at,
        createdAt: v.created_at, rowVersion: v.row_version, warnings: (v.warnings ?? []) as ScanWarning[],
      }));
    const approved = versions.filter((v) => v.status === "approved");
    const current =
      approved.find((v) => versionFlags(v, today, false).includes("live")) ?? approved[0] ?? null;
    const flags: DocFlag[] = current ? versionFlags(current, today, supersededIds.has(current.id)) : [];
    if (versions.some((v) => v.status === "draft")) flags.push("draft");
    return { id: d.id, slug: d.slug, title: d.title, office: d.office, topicKey: d.topic_key, visibility: d.visibility, departmentId: d.owner_department_id, current, versions, flags, conflictsWith: [] };
  });

  // conflict: two different live documents on one topic, neither superseding the other
  const live = rows.filter((r) => r.flags.includes("live"));
  for (const r of live) {
    const others = live.filter((o) => o.id !== r.id && o.topicKey === r.topicKey && o.visibility === r.visibility);
    const unlinked = others.filter((o) => o.current?.supersedesVersionId !== r.current?.id && r.current?.supersedesVersionId !== o.current?.id);
    if (unlinked.length) {
      r.flags.push("conflict");
      r.conflictsWith = unlinked.map((o) => o.title);
    }
  }
  return rows;
}

/** One version with its text (for the review/approve page). */
export async function getVersion(campusId: string, versionId: string) {
  const { data } = await serviceClient()
    .from("document_versions")
    .select("id, document_id, version, status, effective_from, effective_to, review_due, supersedes_version_id, uploaded_by, approved_by, approved_at, created_at, row_version, warnings, content, file_path, documents(title, office, topic_key, visibility)")
    .eq("campus_id", campusId)
    .eq("id", versionId)
    .maybeSingle();
  if (!data) return null;
  const doc = (data as unknown as { documents: { title: string; office: string; topic_key: string; visibility: string } }).documents;
  const { count } = await serviceClient().from("chunks").select("id", { count: "exact", head: true }).eq("campus_id", campusId).eq("document_version_id", versionId);
  const { count: embedded } = await serviceClient().from("chunks").select("id", { count: "exact", head: true }).eq("campus_id", campusId).eq("document_version_id", versionId).not("embedding", "is", null);
  return { ...data, doc, chunks: count ?? 0, embedded: embedded ?? 0, warnings: (data.warnings ?? []) as ScanWarning[] };
}
