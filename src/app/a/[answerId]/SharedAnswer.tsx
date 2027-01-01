"use client";
import { useState } from "react";
import Link from "next/link";
import type { Answer } from "@/server/modules/answer/contract";
import { Header } from "@/components/shell/Header";
import { AnswerCard } from "@/components/answer/AnswerCard";
import { SourceDetail } from "@/components/answer/SourceView";
import { Sheet } from "@/components/ui/primitives";
import { fmtDateTime } from "@/lib/format";

export function SharedAnswer({ answer, createdAt, campus }: { answer: Answer; createdAt: string; campus: { slug: string; name: string; accent: string } }) {
  const [n, setN] = useState<number | null>(null);
  const src = answer.sources.find((s) => s.n === n);
  return (
    <div data-campus style={{ ["--campus" as string]: campus.accent }} className="min-h-svh">
      <Header campusName={campus.name} accent={campus.accent} area="Saved answer" nav={[{ href: `/${campus.slug}/ask`, label: "Ask a question" }]} />
      <main id="main" className="mx-auto max-w-2xl space-y-4 px-4 py-6">
        <p className="text-[13.5px] text-ink-3">
          Answered {fmtDateTime(createdAt)}, from the notices in effect that day. Notices may have changed since.
        </p>
        <div className="flex justify-end">
          <p className="max-w-[85%] rounded-2xl rounded-br-md bg-accent px-4 py-2.5 text-[15px] text-accent-ink">{answer.question}</p>
        </div>
        <AnswerCard answer={answer} onCite={setN} activeCite={n} readOnly />
        <Link href={`/${campus.slug}/ask`} className="inline-flex min-h-11 items-center rounded-lg border border-line-2 bg-surface px-4 text-[15px] font-medium hover:bg-sunk">
          Ask your own question
        </Link>
      </main>
      <Sheet open={!!src} onOpenChange={(o) => !o && setN(null)} title="Source">
        {src ? <SourceDetail s={src} /> : null}
      </Sheet>
    </div>
  );
}
