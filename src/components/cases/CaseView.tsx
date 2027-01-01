"use client";
import { useEffect, useRef, useState } from "react";
import clsx from "clsx";
import { CheckCircle2, Circle, Info, MessageSquareText, RefreshCw } from "lucide-react";
import { fmtDate, fmtDateTime, STATUS_TONE, STUDENT_STATUS, type CaseStatus } from "./format";

export type CaseData = {
  id: string;
  publicNo: string;
  status: CaseStatus;
  attempts: number;
  departmentName: string;
  question: string;
  createdAt: string;
  updatedAt: string;
  dueAt: string;
  reply: string | null;
  events: { kind: string; at: string; note: string | null }[];
};

const MAX_ATTEMPTS = 5;
const STEPS: { label: string; kinds: string[] }[] = [
  { label: "Received", kinds: ["submitted"] },
  { label: "Delivered to office", kinds: ["delivered", "dead_lettered"] },
  { label: "Office working", kinds: ["started"] },
  { label: "Replied", kinds: ["replied"] },
  { label: "Resolved", kinds: ["resolved"] },
];
const REACHED: Record<CaseStatus, number> = { submitted: 0, retrying: 0, delivered: 1, dead_letter: 1, in_progress: 2, replied: 3, resolved: 4 };

const fingerprint = (c: CaseData) => `${c.status}|${c.events.length}|${c.reply ?? ""}`;

/** Polls every 5 s while the tab is visible, backing off to 30 s while nothing changes. Stops once resolved. */
function useCasePolling(campus: string, initial: CaseData) {
  const [data, setData] = useState(initial);
  const last = useRef(fingerprint(initial));
  const done = data.status === "resolved";

  useEffect(() => {
    if (done) return;
    const url = `/api/v1/t/${campus}/cases/${initial.id}`;
    let delay = 5000;
    let timer: ReturnType<typeof setTimeout> | undefined;
    let alive = true;
    const schedule = () => {
      clearTimeout(timer);
      if (alive && !document.hidden) timer = setTimeout(tick, delay);
    };
    async function tick() {
      try {
        const r = await fetch(url, { cache: "no-store" });
        if (r.ok) {
          const next = (await r.json()) as CaseData;
          if (fingerprint(next) !== last.current) {
            last.current = fingerprint(next);
            setData(next);
            delay = 5000;
          } else delay = Math.min(delay * 1.5, 30_000);
        } else delay = 30_000;
      } catch {
        delay = 30_000;
      }
      schedule();
    }
    const onVisible = () => {
      if (!document.hidden) {
        delay = 5000;
        tick();
      } else clearTimeout(timer);
    };
    schedule();
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      alive = false;
      clearTimeout(timer);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [campus, initial.id, done]);

  return data;
}

export function CaseView({ campus, initial }: { campus: string; initial: CaseData }) {
  const c = useCasePolling(campus, initial);
  const reached = REACHED[c.status];
  const at = (kinds: string[]) => c.events.find((e) => kinds.includes(e.kind))?.at;

  return (
    <article className="space-y-5">
      <header>
        <div className="flex flex-wrap items-center gap-2">
          <h1 className="text-xl font-semibold tracking-tight tabular">Case {c.publicNo}</h1>
          <span className={clsx("rounded-full px-2.5 py-0.5 text-sm font-medium", STATUS_TONE[c.status])}>{STUDENT_STATUS[c.status]}</span>
        </div>
        <p className="mt-1 text-sm text-ink-2">
          {c.departmentName} · Opened {fmtDateTime(c.createdAt)}
        </p>
      </header>

      {c.status === "retrying" ? (
        <div role="status" className="flex gap-3 rounded-xl border border-warn-line bg-warn-soft p-4 text-warn">
          <RefreshCw className="mt-0.5 size-5 shrink-0" aria-hidden />
          <p className="text-[15px]">
            <span className="font-medium">Delivery retrying (attempt {Math.min(c.attempts + 1, MAX_ATTEMPTS)} of {MAX_ATTEMPTS}).</span> Your case is saved. We&apos;ll keep trying to reach the office.
          </p>
        </div>
      ) : null}
      {c.status === "dead_letter" ? (
        <div role="status" className="flex gap-3 rounded-xl border border-info-line bg-info-soft p-4 text-info">
          <Info className="mt-0.5 size-5 shrink-0" aria-hidden />
          <p className="text-[15px]">We couldn&apos;t reach that office, so your case was sent to the Helpdesk instead. They&apos;ll pass it on.</p>
        </div>
      ) : null}

      <section aria-labelledby="timeline-h" className="rounded-xl border border-line bg-surface p-4">
        <h2 id="timeline-h" className="sr-only">Status</h2>
        <ol className="space-y-3">
          {STEPS.map((s, i) => {
            const done = i <= reached;
            const when = at(s.kinds);
            const label = i === 1 && c.status === "dead_letter" ? "Sent to the Helpdesk" : s.label;
            return (
              <li key={s.label} className="flex items-start gap-3">
                {done ? <CheckCircle2 className="mt-0.5 size-5 shrink-0 text-accent" aria-hidden /> : <Circle className="mt-0.5 size-5 shrink-0 text-line-2" aria-hidden />}
                <div className="flex min-w-0 flex-1 flex-wrap items-baseline justify-between gap-x-3">
                  <span className={done ? "font-medium text-ink" : "text-ink-3"}>
                    {label}
                    <span className="sr-only">{done ? " (done)" : " (not yet)"}</span>
                  </span>
                  {done && when ? <span className="text-sm text-ink-3 tabular">{fmtDateTime(when)}</span> : null}
                </div>
              </li>
            );
          })}
        </ol>
      </section>

      {c.reply ? (
        <section aria-labelledby="reply-h" className="rounded-xl border border-line bg-surface p-4">
          <h2 id="reply-h" className="flex items-center gap-2 font-semibold">
            <MessageSquareText className="size-5 text-accent" aria-hidden />
            Reply from the {c.departmentName}
          </h2>
          <p className="mt-2 whitespace-pre-wrap break-words text-[15px] leading-relaxed">{c.reply}</p>
        </section>
      ) : c.status !== "resolved" ? (
        <p className="text-sm text-ink-2">Usually replies by {fmtDate(c.dueAt)}. This page updates by itself.</p>
      ) : null}

      <section aria-labelledby="q-h">
        <h2 id="q-h" className="text-sm font-medium text-ink-2">Your question</h2>
        <p className="mt-1 whitespace-pre-wrap break-words rounded-xl bg-sunk p-4 text-[15px]">{c.question}</p>
        <p className="mt-2 text-[13px] text-ink-3">Personal numbers you typed are hidden. Only the office sees your roll number.</p>
      </section>
    </article>
  );
}
