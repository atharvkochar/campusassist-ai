import Link from "next/link";
import clsx from "clsx";

/** Logo mark: a speech bubble with a tick. Inherits the campus accent where one is set. */
export function Mark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 64 64" aria-hidden className={clsx("shrink-0", className)}>
      <rect width="64" height="64" rx="14" fill="var(--accent)" />
      <path d="M17 19h24a7 7 0 0 1 7 7v9a7 7 0 0 1-7 7H30l-9 8v-8h-4V19z" fill="var(--accent-ink)" />
      <path d="M25 30.5l4.5 4.5L40 24.5" fill="none" stroke="var(--accent)" strokeWidth="4.5" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

/** Clickable logo that always goes home. */
export function Brand({ sub, className }: { sub?: string; className?: string }) {
  return (
    <Link href="/" className={clsx("flex min-w-0 items-center gap-2.5 rounded-lg", className)} aria-label="CampusAssist home">
      <Mark className="size-8" />
      <span className="flex min-w-0 flex-col leading-tight">
        <span className="font-semibold tracking-tight">CampusAssist</span>
        {sub ? <span className="truncate text-[13px] text-ink-3">{sub}</span> : null}
      </span>
    </Link>
  );
}
