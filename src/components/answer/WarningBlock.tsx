import { AlertTriangle, CalendarClock, Info, Languages, ShieldOff, Split } from "lucide-react";
import type { Warning } from "@/server/modules/answer/contract";

const AMBER = new Set(["conflict", "stale", "superseded", "expired", "future_effective", "undated"]);
const ICON: Record<string, typeof Info> = {
  conflict: Split,
  stale: CalendarClock,
  superseded: CalendarClock,
  expired: CalendarClock,
  future_effective: CalendarClock,
  undated: CalendarClock,
  degraded: Info,
  language: Languages,
  pii: ShieldOff,
  partial: AlertTriangle,
};

export function WarningBlock({ warnings, onCite }: { warnings: Warning[]; onCite: (n: number) => void }) {
  if (!warnings.length) return null;
  const sorted = [...warnings].sort((a, b) => Number(AMBER.has(b.kind)) - Number(AMBER.has(a.kind)));
  return (
    <ul className="space-y-2">
      {sorted.map((w, i) => {
        const Icon = ICON[w.kind] ?? Info;
        const amber = AMBER.has(w.kind);
        return (
          <li key={i} className={`flex gap-2.5 rounded-lg border px-3 py-2.5 text-[14px] leading-snug ${amber ? "border-warn-line bg-warn-soft text-ink" : "border-info-line bg-info-soft text-ink"}`}>
            <Icon className={`mt-0.5 size-4 shrink-0 ${amber ? "text-warn" : "text-info"}`} aria-hidden />
            <span>
              {w.message}
              {w.refs.length ? (
                <span className="whitespace-nowrap">
                  {" "}
                  {w.refs.map((n) => (
                    <button key={n} type="button" onClick={() => onCite(n)} className="ml-1 text-[13px] font-medium text-accent underline underline-offset-2" aria-label={`Open source ${n}`}>
                      [{n}]
                    </button>
                  ))}
                </span>
              ) : null}
            </span>
          </li>
        );
      })}
    </ul>
  );
}
