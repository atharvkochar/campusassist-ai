import Link from "next/link";
import clsx from "clsx";

/**
 * Logo mark: a notice with a folded corner and a speech tail, one line marked with a highlighter.
 * Squircle tile in the campus accent (Kestrel crimson by default); charcoal lines, pink highlighter.
 */
export function Mark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 64 64" aria-hidden className={clsx("shrink-0", className)}>
      <path d="M32 0C56.5 0 64 7.5 64 32S56.5 64 32 64 0 56.5 0 32 7.5 0 32 0Z" fill="var(--campus, #a3162e)" />
      <path d="M19 15.5a3 3 0 0 1 3-3h15.5l7.5 7.5v24.5a3 3 0 0 1-3 3H29l-8 6.5v-6.5h-2z" fill="#fff" />
      <path d="M37.5 12.5V20h7.5" fill="#f3c9d1" />
      <rect x="22.5" y="29" width="19" height="7" rx="1.6" fill="#f8d3da" />
      <path d="M24.5 24h11M24.5 32.5h13M24.5 41h8" stroke="#23262b" strokeWidth="2.6" strokeLinecap="round" />
    </svg>
  );
}

/** Clickable logo that always goes home. */
export function Brand({ sub, className }: { sub?: string; className?: string }) {
  return (
    <Link href="/" className={clsx("flex min-w-0 items-center gap-2.5 rounded-lg", className)} aria-label="CampusAssist home">
      <Mark className="size-9" />
      <span className="flex min-w-0 flex-col leading-tight">
        <span className="text-[17px] font-semibold tracking-[-0.01em] [font-stretch:92%]">CampusAssist</span>
        {sub ? <span className="truncate text-[13px] text-ink-3">{sub}</span> : null}
      </span>
    </Link>
  );
}
