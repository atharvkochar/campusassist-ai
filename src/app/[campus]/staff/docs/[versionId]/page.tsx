import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { AlertTriangle, ArrowLeft } from "lucide-react";
import { requireRole } from "@/server/auth/session";
import { formatIst } from "@/server/platform/clock";
import { getVersion } from "@/server/modules/ingestion/documents";
import { DocsHeader } from "../DocsHeader";
import { ApproveButton } from "./ApproveButton";
import { Badge, fmtDateTime } from "@/components/admin/ui";

export const metadata: Metadata = { title: "Document version" };

const UUID = /^[0-9a-f-]{36}$/i;

export default async function VersionPage({ params }: { params: Promise<{ campus: string; versionId: string }> }) {
  const { campus: slug, versionId } = await params;
  const { viewer, campus, memberships } = await requireRole(slug, ["doc_owner", "campus_admin"]);
  if (!UUID.test(versionId)) notFound();
  const v = await getVersion(campus.id, versionId);
  if (!v) notFound();
  const isAdmin = memberships.some((m) => m.role === "campus_admin");
  const mine = v.uploaded_by === viewer.userId;

  return (
    <div className="min-h-svh">
      <DocsHeader campus={campus} viewerName={viewer.name} isAdmin={isAdmin} />
      <main id="main" className="mx-auto max-w-3xl px-4 pt-4 pb-[max(2rem,env(safe-area-inset-bottom))]">
        <Link href={`/${slug}/staff/docs`} className="-ml-2 mb-2 inline-flex min-h-11 items-center gap-1.5 rounded-lg px-2 text-sm text-ink-2 hover:text-ink">
          <ArrowLeft className="size-4" aria-hidden /> Documents
        </Link>
        <div className="flex flex-wrap items-center gap-2">
          <h1 className="text-xl font-semibold">{v.doc.title}</h1>
          <Badge tone={v.status === "approved" ? "ok" : v.status === "draft" ? "info" : "neutral"}>
            v{v.version} · {v.status === "draft" ? "draft" : v.status}
          </Badge>
        </div>
        <dl className="mt-3 grid grid-cols-2 gap-x-4 gap-y-2 rounded-xl border border-line bg-surface p-4 text-sm sm:grid-cols-3">
          <Item k="Office" v={v.doc.office} />
          <Item k="Effective" v={`${v.effective_from ? formatIst(v.effective_from) : "Undated"}${v.effective_to ? ` – ${formatIst(v.effective_to)}` : " onward"}`} />
          <Item k="Review by" v={v.review_due ? formatIst(v.review_due) : "–"} />
          <Item k="Uploaded" v={`${fmtDateTime(v.created_at)}${mine ? " by you" : ""}`} />
          <Item k="Indexed" v={`${v.chunks} passages · ${v.embedded === v.chunks && v.chunks ? "keyword + meaning" : v.embedded ? `${v.embedded} with meaning search` : "keyword only"}`} />
          <Item k="Replaces" v={v.supersedes_version_id ? "The current approved version" : "Nothing (new document)"} />
          {v.approved_at ? <Item k="Approved" v={fmtDateTime(v.approved_at)} /> : null}
          <Item k="Visible to" v={v.doc.visibility === "staff" ? "Staff only" : "Students and staff"} />
        </dl>

        {v.warnings.length ? (
          <div className="mt-4 rounded-xl border border-warn-line bg-warn-soft p-4 text-sm text-warn">
            <p className="flex items-center gap-1.5 font-medium"><AlertTriangle className="size-4" aria-hidden /> Check before approving</p>
            <ul className="mt-1 list-disc pl-5">
              {v.warnings.map((w) => <li key={w.kind}>{w.message}</li>)}
            </ul>
          </div>
        ) : null}

        {v.status === "draft" ? (
          <div className="mt-4 rounded-xl border border-line bg-surface p-4">
            <h2 className="font-semibold">Approve and publish</h2>
            <p className="mt-1 text-sm text-ink-2">
              {mine
                ? "You uploaded this version. A campus admin other than you must approve it (maker-checker)."
                : isAdmin
                  ? "Publishing makes it live for students on its effective date, closes the version it replaces, and refreshes cached answers that cited it."
                  : "A campus admin approves drafts. You can review it here."}
            </p>
            <div className="mt-3">
              <ApproveButton campus={slug} versionId={v.id} />
            </div>
          </div>
        ) : null}

        <h2 className="mt-6 mb-2 font-semibold">Text students will be answered from</h2>
        <pre className="max-h-[60dvh] overflow-auto whitespace-pre-wrap break-words rounded-xl border border-line bg-surface p-4 font-sans text-[15px] leading-relaxed">{v.content}</pre>
      </main>
    </div>
  );
}

function Item({ k, v }: { k: string; v: string }) {
  return (
    <div>
      <dt className="text-ink-3">{k}</dt>
      <dd>{v}</dd>
    </div>
  );
}
