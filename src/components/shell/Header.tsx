import Link from "next/link";
import clsx from "clsx";

export type NavItem = { href: string; label: string; active?: boolean; count?: number };

/**
 * Shared top bar for every surface. The 3 px accent stripe + campus name make the tenant unmistakable.
 * Staff/admin pass `who` (signed-in persona) and `right` (e.g. a sign-out form).
 */
export function Header({ campusName, accent, area, nav = [], who, right }: { campusName: string; accent: string; area?: string; nav?: NavItem[]; who?: string; right?: React.ReactNode }) {
  return (
    <header className="sticky top-0 z-30 border-b border-line bg-paper/95 backdrop-blur supports-[backdrop-filter]:bg-paper/80" style={{ borderTop: `3px solid ${accent}` }}>
      <div className="mx-auto flex h-14 max-w-6xl items-center gap-3 px-4">
        <Link href="/" className="flex min-w-0 items-baseline gap-2">
          <span className="truncate font-semibold tracking-tight">{campusName}</span>
          {area ? <span className="hidden text-sm text-ink-3 sm:inline">· {area}</span> : null}
        </Link>
        <nav className="ml-auto flex items-center gap-1 overflow-x-auto" aria-label="Sections">
          {nav.map((n) => (
            <Link
              key={n.href}
              href={n.href}
              aria-current={n.active ? "page" : undefined}
              className={clsx("whitespace-nowrap rounded-lg px-3 py-2 text-sm", n.active ? "bg-accent-soft font-medium text-accent" : "text-ink-2 hover:bg-sunk hover:text-ink")}
            >
              {n.label}
              {n.count ? <span className="ml-1.5 rounded-full bg-accent px-1.5 text-xs text-accent-ink tabular">{n.count}</span> : null}
            </Link>
          ))}
        </nav>
        {who ? <span className="hidden text-sm text-ink-3 md:inline">{who}</span> : null}
        {right}
      </div>
    </header>
  );
}
