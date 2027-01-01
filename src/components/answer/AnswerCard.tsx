"use client";
import { useState } from "react";
import { Check, Link2, Mail, MapPin, Phone, Send, ThumbsDown, ThumbsUp } from "lucide-react";
import type { Answer } from "@/server/modules/answer/contract";
import { Button, Chip } from "@/components/ui/primitives";
import { AnswerBlocks } from "./AnswerBlocks";
import { TrustStrip } from "./TrustStrip";
import { WarningBlock } from "./WarningBlock";
import { SourceRow } from "./SourceView";

const ROUTE_FIRST = new Set(["DECISION_REFUSED_ROUTED", "PERSONAL_STATUS_ROUTED", "INSUFFICIENT_ROUTED", "ANSWERED_CONFLICT", "ANSWERED_OUTDATED", "DEGRADED_LINKS_ONLY"]);

export function AnswerCard({ answer, onCite, activeCite, onRoute, onAsk, readOnly, sidePanel }: { answer: Answer; onCite: (n: number) => void; activeCite?: number | null; onRoute?: () => void; onAsk?: (q: string) => void; readOnly?: boolean; sidePanel?: boolean }) {
  const [vote, setVote] = useState<boolean | null>(null);
  const [copied, setCopied] = useState(false);
  const a = answer;
  const routeFirst = ROUTE_FIRST.has(a.outcome) || a.warnings.some((w) => w.kind === "stale");
  const office = a.routeOffer?.departmentName;

  async function feedback(helpful: boolean) {
    setVote(helpful);
    await fetch(`/api/v1/answers/${a.answerId}/feedback`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ helpful }) }).catch(() => undefined);
  }
  async function copyLink() {
    const url = `${location.origin}/a/${a.answerId}`;
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      window.open(url, "_blank");
    }
  }

  return (
    <article className="ca-wipe ca-sweep rounded-2xl border border-line bg-surface shadow-card" aria-label="Answer">
      <div className="space-y-3.5 px-4 pt-3.5 pb-4 sm:px-5">
        <TrustStrip answer={a} />
        <AnswerBlocks blocks={a.blocks} sources={a.sources} onCite={onCite} active={activeCite} />

        {a.outcome === "SAFETY_ESCALATED" && a.helplines?.length ? (
          <ul className="grid gap-2 sm:grid-cols-2">
            {a.helplines.map((h) => (
              <li key={h.number}>
                <a href={`tel:${h.number.replace(/[^\d+]/g, "")}`} className="flex items-center gap-3 rounded-lg border border-line-2 px-3 py-2.5 hover:border-accent">
                  <Phone className="size-4 shrink-0 text-accent" aria-hidden />
                  <span className="min-w-0">
                    <span className="block text-[14.5px] font-semibold tabular">
                      {h.name} · {h.number}
                    </span>
                    {h.note ? <span className="block text-[12.5px] text-ink-3">{h.note}</span> : null}
                  </span>
                </a>
              </li>
            ))}
          </ul>
        ) : null}

        <WarningBlock warnings={a.warnings} onCite={onCite} />

        {a.clarify?.length && !readOnly ? (
          <div className="flex flex-wrap gap-2">
            {a.clarify.map((q) => (
              <Chip key={q} onClick={() => onAsk?.(q)}>
                {q}
              </Chip>
            ))}
          </div>
        ) : null}

        {a.contacts?.length && a.outcome !== "SAFETY_ESCALATED" ? (
          <ul className="space-y-2">
            {a.contacts.map((c) => (
              <li key={c.slug} className="rounded-lg bg-sunk px-3 py-2.5 text-[13.5px]">
                <p className="font-semibold text-ink">{c.name}</p>
                <p className="mt-1 flex flex-wrap gap-x-4 gap-y-1 text-ink-2">
                  {c.phone ? (
                    <a className="inline-flex items-center gap-1 text-accent underline-offset-2 hover:underline" href={`tel:${c.phone.replace(/[^\d+]/g, "")}`}>
                      <Phone className="size-3.5" aria-hidden />
                      <span className="tabular">{c.phone}</span>
                    </a>
                  ) : null}
                  {c.email ? (
                    <a className="inline-flex items-center gap-1 text-accent underline-offset-2 hover:underline" href={`mailto:${c.email}`}>
                      <Mail className="size-3.5" aria-hidden />
                      {c.email}
                    </a>
                  ) : null}
                  {c.room ? (
                    <span className="inline-flex items-center gap-1">
                      <MapPin className="size-3.5" aria-hidden />
                      {c.room}
                    </span>
                  ) : null}
                </p>
                {c.hours ? <p className="mt-0.5 text-ink-3">{c.hours}</p> : null}
              </li>
            ))}
          </ul>
        ) : null}
      </div>

      {a.sources.length ? (
        <div className={`ca-stage border-t border-line px-2 py-2 sm:px-3 ${sidePanel ? "lg:hidden" : ""}`}>
          <p className="px-2 pt-1 pb-0.5 text-[12.5px] font-medium text-ink-3">{a.outcome === "INSUFFICIENT_ROUTED" ? "Closest notices found (they don't answer this)" : "Sources"}</p>
          {a.sources.map((s) => (
            <SourceRow key={s.n} s={s} onOpen={() => onCite(s.n)} active={activeCite === s.n} />
          ))}
        </div>
      ) : null}

      {!readOnly ? (
        <div className="flex flex-wrap items-center gap-2 border-t border-line px-3 py-2.5 sm:px-4">
          {onRoute && office && a.outcome !== "OUT_OF_SCOPE" && a.outcome !== "CLARIFY" ? (
            <Button variant={routeFirst || a.outcome === "SAFETY_ESCALATED" ? "primary" : "secondary"} size="sm" onClick={onRoute}>
              <Send className="size-4" aria-hidden />
              {a.outcome === "SAFETY_ESCALATED" ? "Ask a counsellor to reach out" : routeFirst ? `Send to ${office}` : `Still stuck? Ask ${office}`}
            </Button>
          ) : null}
          <div className="ml-auto flex items-center gap-1">
            {a.outcome.startsWith("ANSWERED") ? (
              <>
                <span className="mr-1 hidden text-[13px] text-ink-3 sm:inline">{vote === null ? "Helpful?" : "Thanks"}</span>
                <button type="button" aria-label="Helpful" aria-pressed={vote === true} onClick={() => feedback(true)} className={`ca-press grid size-9 cursor-pointer place-items-center rounded-lg hover:bg-sunk ${vote === true ? "ca-pulse ca-ring text-accent" : "text-ink-3"}`}>
                  <ThumbsUp className="size-4" fill={vote === true ? "currentColor" : "none"} />
                </button>
                <button type="button" aria-label="Not helpful" aria-pressed={vote === false} onClick={() => feedback(false)} className={`ca-press grid size-9 cursor-pointer place-items-center rounded-lg hover:bg-sunk ${vote === false ? "ca-pulse text-danger" : "text-ink-3"}`}>
                  <ThumbsDown className="size-4" fill={vote === false ? "currentColor" : "none"} />
                </button>
              </>
            ) : null}
            <button type="button" onClick={copyLink} className={`ca-press inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-lg px-2 text-[13px] hover:bg-sunk ${copied ? "text-ok" : "text-ink-3 hover:text-ink"}`}>
              <span className={`ca-swap ${copied ? "ca-pulse" : ""}`} data-on={copied}>
                <Link2 className="size-4" aria-hidden />
                <Check className="size-4" aria-hidden />
              </span>
              <span aria-live="polite">{copied ? "Link copied" : "Copy link"}</span>
            </button>
          </div>
        </div>
      ) : null}
    </article>
  );
}
