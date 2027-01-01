import { AlertTriangle, BookOpen, CircleCheck, FileQuestion, HeartHandshake, Info, Landmark, Lock, Phone, RefreshCw } from "lucide-react";
import type { Answer } from "@/server/modules/answer/contract";
import { ago, fmtDate } from "@/lib/format";

type Tone = "ok" | "warn" | "info" | "care";
const toneClass: Record<Tone, string> = {
  ok: "text-ok",
  warn: "text-warn",
  info: "text-info",
  care: "text-accent",
};

/** One line, icon + words, that says where this answer came from. The server decides; this only labels it. */
export function trustFor(a: Answer): { tone: Tone; Icon: typeof Info; text: string } | null {
  const n = new Set(a.sources.map((s) => s.docId)).size;
  const docs = `${n} approved notice${n === 1 ? "" : "s"}`;
  switch (a.outcome) {
    case "SAFETY_ESCALATED":
      return { tone: "care", Icon: HeartHandshake, text: "Support is available right now" };
    case "DECISION_REFUSED_ROUTED":
      return { tone: "info", Icon: Landmark, text: "The office decides this, not CampusAssist" };
    case "PERSONAL_STATUS_ROUTED":
      return { tone: "info", Icon: Lock, text: "Only the office can see your records" };
    case "INSUFFICIENT_ROUTED":
      return { tone: "info", Icon: FileQuestion, text: "Not in the approved notices" };
    case "OUT_OF_SCOPE":
      return { tone: "info", Icon: Info, text: "Outside what CampusAssist covers" };
    case "DEGRADED_LINKS_ONLY":
      return { tone: "info", Icon: Phone, text: "Search is unavailable: office contacts instead" };
    case "CLARIFY":
      return null;
    case "ANSWERED_CONFLICT":
      return { tone: "warn", Icon: AlertTriangle, text: "These notices disagree" };
    case "ANSWERED_OUTDATED":
      return { tone: "warn", Icon: AlertTriangle, text: "This notice is no longer in effect" };
  }
  if (a.warnings.some((w) => w.kind === "stale" || w.kind === "undated")) return { tone: "warn", Icon: AlertTriangle, text: "This may be out of date" };
  if (a.mode === "extractive") return { tone: "info", Icon: BookOpen, text: `Exact passages from ${docs} (AI summary unavailable)` };
  if (a.mode === "cache") return { tone: "ok", Icon: RefreshCw, text: `Same answer as ${ago(a.cache?.ageSec ?? 0)} ago · notices unchanged` };
  return { tone: "ok", Icon: CircleCheck, text: `From ${docs} · every date and amount checked` };
}

export function TrustStrip({ answer }: { answer: Answer }) {
  const t = trustFor(answer);
  if (!t) return null;
  return (
    <p className={`flex items-start gap-2 text-[13.5px] font-medium ${toneClass[t.tone]}`}>
      <t.Icon className="mt-0.5 size-4 shrink-0" aria-hidden />
      <span>
        {t.text}
        <span className="font-normal text-ink-3"> · as of {fmtDate(answer.asOf)}</span>
      </span>
    </p>
  );
}
