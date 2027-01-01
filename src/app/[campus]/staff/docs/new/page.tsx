import type { Metadata } from "next";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { requireRole } from "@/server/auth/session";
import { getDepartments } from "@/server/platform/campus";
import { addDays, istDate, now } from "@/server/platform/clock";
import { listDocuments } from "@/server/modules/ingestion/documents";
import { DocsHeader } from "../DocsHeader";
import { UploadWizard } from "./UploadWizard";

export const metadata: Metadata = { title: "Upload document" };

export default async function NewDocPage({ params, searchParams }: { params: Promise<{ campus: string }>; searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const { campus: slug } = await params;
  const sp = await searchParams;
  const { viewer, campus, memberships } = await requireRole(slug, ["doc_owner", "campus_admin"]);
  const today = istDate(now());
  const [depts, docs] = await Promise.all([getDepartments(campus), listDocuments(campus.id, today)]);
  const mine = depts.find((d) => d.id === memberships.find((m) => m.departmentId)?.departmentId);
  const replaceable = docs
    .filter((d) => d.current)
    .map((d) => ({ id: d.id, title: d.title, version: d.current!.version, effectiveFrom: d.current!.effectiveFrom, office: d.office, pending: d.flags.includes("draft") }));

  return (
    <div className="min-h-svh">
      <DocsHeader campus={campus} viewerName={viewer.name} isAdmin={memberships.some((m) => m.role === "campus_admin")} />
      <main id="main" className="mx-auto max-w-2xl px-4 pt-4 pb-[max(2rem,env(safe-area-inset-bottom))]">
        <Link href={`/${slug}/staff/docs`} className="-ml-2 mb-2 inline-flex min-h-11 items-center gap-1.5 rounded-lg px-2 text-sm text-ink-2 hover:text-ink">
          <ArrowLeft className="size-4" aria-hidden /> Documents
        </Link>
        <h1 className="mb-4 text-xl font-semibold">Upload a document</h1>
        <UploadWizard
          campus={slug}
          departments={depts.filter((d) => d.id).map((d) => ({ slug: d.slug, name: d.name }))}
          defaultDepartment={mine?.slug ?? depts.find((d) => d.isDefault)?.slug ?? ""}
          docs={replaceable}
          today={today}
          defaultReview={addDays(today, 180)}
          preselect={typeof sp.supersedes === "string" ? sp.supersedes : ""}
        />
      </main>
    </div>
  );
}
