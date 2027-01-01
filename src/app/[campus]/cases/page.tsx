import type { Metadata } from "next";
import Link from "next/link";
import { cookies } from "next/headers";
import { notFound } from "next/navigation";
import { ChevronRight } from "lucide-react";
import clsx from "clsx";
import { getCampus } from "@/server/platform/campus";
import { listCasesForSession } from "@/server/modules/routing/service";
import { StudentShell } from "@/components/cases/StudentShell";
import { fmtDate, STATUS_TONE, STUDENT_STATUS } from "@/components/cases/format";

export const metadata: Metadata = { title: "My cases" };

export default async function CasesPage({ params }: { params: Promise<{ campus: string }> }) {
  const { campus: slug } = await params;
  const campus = await getCampus(slug);
  if (!campus) notFound();
  const sid = (await cookies()).get("ca_sid")?.value ?? "";
  const cases = await listCasesForSession(campus, sid);

  return (
    <StudentShell campus={campus} active="cases">
      <h1 className="text-xl font-semibold tracking-tight">My cases</h1>
      <p className="mt-1 text-sm text-ink-2">Questions you sent to an office from this device.</p>
      {cases.length ? (
        <ul className="mt-5 divide-y divide-line overflow-hidden rounded-xl border border-line bg-surface">
          {cases.map((c) => (
            <li key={c.id}>
              <Link href={`/${slug}/cases/${c.id}`} className="flex min-h-16 items-center gap-3 px-4 py-3 hover:bg-sunk">
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-medium tabular">{c.publicNo}</span>
                    <span className={clsx("rounded-full px-2 py-0.5 text-[13px] font-medium", STATUS_TONE[c.status])}>{STUDENT_STATUS[c.status]}</span>
                  </div>
                  <p className="mt-0.5 truncate text-sm text-ink-2">
                    {c.departmentName} · {fmtDate(c.createdAt)}
                  </p>
                </div>
                <ChevronRight className="size-5 shrink-0 text-ink-3" aria-hidden />
              </Link>
            </li>
          ))}
        </ul>
      ) : (
        <div className="mt-5 rounded-xl border border-line bg-surface p-5">
          <p className="text-ink-2">No cases yet. When CampusAssist can&apos;t answer something, you can send your question to the right office from the answer.</p>
          <Link href={`/${slug}/ask`} className="mt-4 inline-flex min-h-11 items-center rounded-lg bg-accent px-4 font-medium text-accent-ink">
            Ask a question
          </Link>
        </div>
      )}
    </StudentShell>
  );
}
