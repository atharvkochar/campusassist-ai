import type { Metadata } from "next";
import Link from "next/link";
import { cookies } from "next/headers";
import { notFound } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { getCampus } from "@/server/platform/campus";
import { getCaseForSession } from "@/server/modules/routing/service";
import { CaseView } from "@/components/cases/CaseView";
import { StudentShell } from "@/components/cases/StudentShell";

export const metadata: Metadata = { title: "Your case" };

export default async function CasePage({ params }: { params: Promise<{ campus: string; id: string }> }) {
  const { campus: slug, id } = await params;
  const campus = await getCampus(slug);
  if (!campus) notFound();
  const sid = (await cookies()).get("ca_sid")?.value ?? "";
  const c = await getCaseForSession(campus, id, sid);

  return (
    <StudentShell campus={campus} active="case">
      <Link href={`/${slug}/cases`} className="-ml-2 mb-3 inline-flex min-h-11 items-center gap-1.5 rounded-lg px-2 text-sm text-ink-2 hover:text-ink">
        <ArrowLeft className="size-4" aria-hidden /> My cases
      </Link>
      {c ? (
        <CaseView campus={slug} initial={c} />
      ) : (
        <div className="rounded-xl border border-line bg-surface p-5">
          <h1 className="text-lg font-semibold">We couldn&apos;t find this case on this device</h1>
          <p className="mt-1 text-ink-2">Cases are linked to the browser you sent them from. Open the link on that device, or ask your question again.</p>
          <Link href={`/${slug}/ask`} className="mt-4 inline-flex min-h-11 items-center rounded-lg bg-accent px-4 font-medium text-accent-ink">
            Ask a question
          </Link>
        </div>
      )}
    </StudentShell>
  );
}
