import Link from "next/link";
import clsx from "clsx";
import { Menu } from "lucide-react";
import { Crest } from "./Crest";
import { ThemeToggle } from "@/components/kit/ThemeToggle";

export type NavItem = { href: string; label: string; active?: boolean; count?: number };

/**
 * Shared top bar. Logo always goes home; the campus name makes the tenant unmistakable.
 * Up to two nav items stay inline on phones; more fold into a menu.
 */
export function Header({ campusName, accent, area, nav = [], who, right }: { campusName: string; accent: string; area?: string; nav?: NavItem[]; who?: string; right?: React.ReactNode }) {
  const fold = nav.length > 2;
  return (
    <header data-print="hide" className="sticky top-0 z-30 border-b border-line bg-surface/90 backdrop-blur supports-[backdrop-filter]:bg-surface/75" data-campus style={{ ["--campus" as string]: accent }}>
      <div className="mx-auto flex h-14 max-w-[1680px] items-center gap-2 px-4 lg:px-6 xl:px-10">
        <Link href="/" className="flex min-w-0 items-center gap-2.5 rounded-lg" aria-label={`CampusAssist home (${campusName})`}>
          <Crest className="size-9" />
          <span className="flex min-w-0 flex-col leading-tight">
            <span className="truncate text-[15px] font-semibold tracking-tight">{campusName}</span>
            {area ? <span className="truncate text-[12px] text-ink-3">{area}</span> : null}
          </span>
        </Link>

        <nav className={clsx("ml-auto items-center gap-1", fold ? "hidden md:flex" : "flex")} aria-label="Sections">
          {nav.map((n) => (
            <NavLink key={n.href} n={n} />
          ))}
        </nav>

        {fold ? (
          <details className="group relative ml-auto md:hidden">
            <summary className="ca-press flex min-h-11 cursor-pointer list-none items-center gap-1.5 rounded-lg px-3 text-sm font-medium text-ink-2 hover:bg-sunk [&::-webkit-details-marker]:hidden">
              <Menu className="size-5" aria-hidden /> Menu
            </summary>
            <div className="ca-pop absolute right-0 z-40 mt-2 grid w-60 gap-0.5 rounded-2xl border border-line bg-surface p-1.5 shadow-card" style={{ ["--origin" as string]: "top right" }}>
              {nav.map((n) => (
                <NavLink key={n.href} n={n} block />
              ))}
              <div className="mt-1 flex items-center justify-between border-t border-line px-3 pt-2.5 pb-1 text-[13px] text-ink-3">
                Theme <ThemeToggle />
              </div>
            </div>
          </details>
        ) : null}

        <span className="hidden md:block">
          <ThemeToggle />
        </span>
        {who ? <span className="hidden max-w-40 truncate text-sm text-ink-3 lg:inline">{who}</span> : null}
        {right}
      </div>
    </header>
  );
}

function NavLink({ n, block }: { n: NavItem; block?: boolean }) {
  return (
    <Link
      href={n.href}
      aria-current={n.active ? "page" : undefined}
      className={clsx(
        "flex min-h-10 items-center whitespace-nowrap rounded-lg px-3 text-sm",
        block && "min-h-11",
        n.active ? "bg-accent-soft font-semibold text-accent" : "text-ink-2 hover:bg-sunk hover:text-ink",
      )}
    >
      {n.label}
      {n.count ? <span className="ml-1.5 rounded-full bg-accent px-1.5 text-xs text-accent-ink tabular">{n.count}</span> : null}
    </Link>
  );
}
