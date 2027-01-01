import type { Metadata } from "next";
import Link from "next/link";
import clsx from "clsx";
import { Plus } from "lucide-react";
import { requireRole } from "@/server/auth/session";
import { formatIst, istDate, now } from "@/server/platform/clock";
import { listDocuments, type DocFlag, type DocRow } from "@/server/modules/ingestion/documents";
import { DocsHeader } from "./DocsHeader";
import { DocChips } from "@/components/admin/DocChips";
import { Badge } from "@/components/admin/ui";

export const metadata: Metadata = { title: "Documents" };

const FILTERS: { key: string; label: string; match: (d: DocRow) => boolean }[] = [
  { key: "all", label: "All", match: () => true },
  { key: "live", label: "Live", match: (d) => d.flags.includes("live") },
  { key: "draft", label: "Waiting for approval", match: (d) => d.flags.includes("draft") },
  { key: "expiring", label: "Expiring ≤14 days", match: (d) => d.flags.includes("expiring") },
  { key: "expired", label: "Expired", match: (d) => d.flags.some((f: DocFlag) => f === "expired" || f === "superseded") },
  { key: "conflict", label: "Conflicts", match: (d) => d.flags.includes("conflict") },
  { key: "review", label: "Review overdue", match: (d) => d.flags.includes("review_overdue") },
];

export default async function DocsPage({ params, searchParams }: { params: Promise<{ campus: string }>; searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const { campus: slug } = await params;
  const sp = await searchParams;
  const { viewer, campus, memberships } = await requireRole(slug, ["doc_owner", "campus_admin"]);
  const isAdmin = memberships.some((m) => m.role === "campus_admin");
  const today = istDate(now());
  const docs = await listDocuments(campus.id, today);
  const filter = FILTERS.find((f) => f.key === sp.filter) ?? FILTERS[0];
  const list = docs.filter(filter.match);
  const drafts = docs.flatMap((d) => d.versions.filter((v) => v.status === "draft").map((v) => ({ d, v })));

  return (
    <div className="min-h-svh">
      <DocsHeader campus={campus} viewerName={viewer.name} isAdmin={isAdmin} />
      <main id="main" className="mx-auto max-w-[1680px] px-4 lg:px-6 xl:px-10 pt-5 pb-[max(2rem,env(safe-area-inset-bottom))]">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <h1 className="text-xl font-semibold">Documents</h1>
          <Link href={`/${slug}/staff/docs/new`} className="inline-flex min-h-11 items-center gap-2 rounded-lg bg-accent px-4 text-[15px] font-medium text-accent-ink hover:brightness-110">
            <Plus className="size-4" aria-hidden /> Upload document
          </Link>
        </div>

        {drafts.length ? (
          <section aria-label="Waiting for approval" className="mb-6 rounded-xl border border-info-line bg-info-soft p-4">
            <h2 className="font-semibold text-info">Waiting for approval</h2>
            <p className="text-sm text-ink-2">Nothing reaches students until a campus admin other than the uploader approves it.</p>
            <ul className="mt-3 space-y-2">
              {drafts.map(({ d, v }) => (
                <li key={v.id}>
                  <Link href={`/${slug}/staff/docs/${v.id}`} className="flex min-h-11 flex-wrap items-center gap-x-3 gap-y-1 rounded-lg bg-surface px-3 py-2 hover:bg-sunk">
                    <span className="font-medium">{d.title}</span>
                    <Badge tone="info">v{v.version}</Badge>
                    <span className="text-sm text-ink-2">
                      uploaded by {v.uploadedBy === viewer.userId ? "you" : v.uploaderName ?? "staff"} · effective {v.effectiveFrom ? formatIst(v.effectiveFrom) : "undated"}
                    </span>
                    {v.warnings.length ? <Badge tone="warn">{v.warnings.length} warning{v.warnings.length > 1 ? "s" : ""}</Badge> : null}
                    <span className="ml-auto text-sm text-accent">{isAdmin && v.uploadedBy !== viewer.userId ? "Review and approve" : "View"}</span>
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        ) : null}

        <nav aria-label="Filter documents" className="-mx-1 mb-3 flex gap-1 overflow-x-auto pb-1">
          {FILTERS.map((f) => {
            const n = docs.filter(f.match).length;
            return (
              <Link
                key={f.key}
                href={`/${slug}/staff/docs?filter=${f.key}`}
                scroll={false}
                aria-current={f.key === filter.key ? "page" : undefined}
                className={clsx("inline-flex min-h-10 items-center gap-1.5 whitespace-nowrap rounded-full border px-3 text-sm", f.key === filter.key ? "border-accent bg-accent-soft font-medium text-accent" : "border-line-2 bg-surface text-ink-2 hover:text-ink")}
              >
                {f.label} <span className="text-xs tabular text-ink-3">{n}</span>
              </Link>
            );
          })}
        </nav>

        {list.length ? (
          <>
            {/* laptop: table */}
            <div className="hidden overflow-hidden rounded-xl border border-line bg-surface md:block">
              <table className="w-full text-left text-sm">
                <thead className="border-b border-line text-ink-2">
                  <tr>
                    <th className="px-4 py-2 font-medium">Title</th>
                    <th className="px-3 py-2 font-medium">Version</th>
                    <th className="px-3 py-2 font-medium">Effective</th>
                    <th className="px-3 py-2 font-medium">Review by</th>
                    <th className="px-3 py-2 font-medium">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-line">
                  {list.map((d) => (
                    <tr key={d.id} className="align-top">
                      <td className="px-4 py-2.5">
                        {d.current ? (
                          <Link href={`/${slug}/staff/docs/${d.current.id}`} className="font-medium hover:text-accent hover:underline">{d.title}</Link>
                        ) : (
                          <span className="font-medium">{d.title}</span>
                        )}
                        <span className="block text-xs text-ink-3">
                          {d.office}
                          {d.visibility === "staff" ? " · staff only" : ""}
                        </span>
                      </td>
                      <td className="px-3 py-2.5 tabular">{d.current ? `v${d.current.version}` : "–"}</td>
                      <td className="px-3 py-2.5 tabular">{range(d)}</td>
                      <td className="px-3 py-2.5 tabular">{d.current?.reviewDue ? formatIst(d.current.reviewDue) : "–"}</td>
                      <td className="px-3 py-2.5">
                        <DocChips flags={d.flags} effectiveFrom={d.current?.effectiveFrom} effectiveTo={d.current?.effectiveTo} conflictsWith={d.conflictsWith} />
                        {d.flags.includes("conflict") ? <span className="mt-1 block text-xs text-ink-3">Disagrees with {d.conflictsWith.join(", ")}</span> : null}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            {/* phone: cards */}
            <ul className="space-y-2 md:hidden">
              {list.map((d) => (
                <li key={d.id}>
                  <Link href={d.current ? `/${slug}/staff/docs/${d.current.id}` : "#"} className="block rounded-xl border border-line bg-surface p-3">
                    <span className="font-medium">{d.title}</span>
                    <span className="block text-xs text-ink-3">
                      {d.office} · {d.current ? `v${d.current.version}` : "no approved version"} · {range(d)}
                    </span>
                    <span className="mt-2 block">
                      <DocChips flags={d.flags} effectiveFrom={d.current?.effectiveFrom} effectiveTo={d.current?.effectiveTo} conflictsWith={d.conflictsWith} />
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          </>
        ) : (
          <p className="rounded-xl border border-line bg-surface p-5 text-ink-2">
            {docs.length ? "No documents match this filter." : "No documents yet. Upload the first one."}
          </p>
        )}
      </main>
    </div>
  );
}

function range(d: DocRow) {
  const v = d.current;
  if (!v) return "–";
  if (!v.effectiveFrom && !v.effectiveTo) return "Undated";
  return `${v.effectiveFrom ? formatIst(v.effectiveFrom) : "…"}${v.effectiveTo ? ` – ${formatIst(v.effectiveTo)}` : " onward"}`;
}
