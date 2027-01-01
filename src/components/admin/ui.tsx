import clsx from "clsx";
import type { CSSProperties, ReactNode } from "react";

export type Tone = "ok" | "warn" | "danger" | "info" | "neutral" | "accent";

const TONE: Record<Tone, string> = {
  ok: "bg-ok-soft text-ok",
  warn: "bg-warn-soft text-warn",
  danger: "bg-danger-soft text-danger",
  info: "bg-info-soft text-info",
  neutral: "bg-sunk text-ink-2",
  accent: "bg-accent-soft text-accent",
};

export function Badge({ tone = "neutral", children, className }: { tone?: Tone; children: ReactNode; className?: string }) {
  return <span className={clsx("inline-flex items-center gap-1 whitespace-nowrap rounded-full px-2 py-0.5 text-xs font-medium", TONE[tone], className)}>{children}</span>;
}

/** Diagonal hatch for simulated states, so a screenshot can never be mistaken for a real outage. */
export const HATCH: CSSProperties = {
  backgroundImage: "repeating-linear-gradient(135deg, color-mix(in srgb, var(--warn) 16%, transparent) 0 6px, transparent 6px 12px)",
};

export function Simulated({ children = "Down" }: { children?: ReactNode }) {
  return (
    <span className="inline-flex items-center rounded-md border border-warn-line px-2 py-0.5 text-xs font-medium text-warn" style={HATCH}>
      {children} (simulated)
    </span>
  );
}

export function Card({ title, children, className, style }: { title?: ReactNode; children: ReactNode; className?: string; style?: CSSProperties }) {
  return (
    <section className={clsx("rounded-xl border border-line bg-surface p-4", className)} style={style}>
      {title ? <h2 className="text-sm font-medium text-ink-2">{title}</h2> : null}
      {children}
    </section>
  );
}

const dtFmt = new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "short", year: "numeric", hour: "numeric", minute: "2-digit", hour12: true, timeZone: "Asia/Kolkata" });
/** "2 Jan 2027, 10:42 am" in IST */
export const fmtDateTime = (iso: string) => dtFmt.format(new Date(iso));
