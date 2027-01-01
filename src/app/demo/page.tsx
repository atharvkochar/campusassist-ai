import type { Metadata } from "next";
import Link from "next/link";

export const metadata: Metadata = { title: "Demo: student and chaos panel side by side" };

/**
 * Judge split view. Both iframes are same-origin, so they share the anonymous `ca_sid` cookie: a switch flipped on the
 * right changes what the student on the left sees, and nobody else.
 */
export default function DemoPage() {
  return (
    <div className="min-h-dvh bg-paper">
      <header className="border-b border-line px-4 py-3" style={{ borderTop: "3px solid #0f5e63" }}>
        <div className="mx-auto flex max-w-[1400px] flex-wrap items-baseline gap-x-3">
          <Link href="/" className="font-semibold tracking-tight">CampusAssist</Link>
          <span className="text-sm text-ink-3">Demo · North campus (sandbox)</span>
          <span className="ml-auto text-sm text-ink-2">Flip a switch on the right, then ask on the left. Only this browser is affected, for 10 minutes.</span>
        </div>
      </header>

      <main className="mx-auto hidden max-w-[1400px] gap-6 px-6 py-6 xl:flex">
        <div className="shrink-0">
          <div className="rounded-[44px] border border-line-2 bg-surface p-3 shadow-sm">
            <iframe src="/north/ask" title="Student chat on a phone" width={390} height={844} className="block rounded-[32px] border border-line bg-paper" />
          </div>
        </div>
        <div className="min-w-0 flex-1">
          <iframe src="/north/admin?panel=chaos" title="Chaos panel" className="block h-[868px] w-full rounded-xl border border-line bg-paper" />
        </div>
      </main>

      <main className="mx-auto max-w-xl space-y-3 px-4 py-6 xl:hidden">
        <p className="text-ink-2">The side-by-side view needs a screen at least 1280 px wide. Open the two halves in tabs of this browser instead; they share your session.</p>
        <Link href="/north/ask" className="flex min-h-11 items-center rounded-lg border border-line-2 bg-surface px-4 hover:bg-sunk">Student chat</Link>
        <Link href="/north/admin?panel=chaos" className="flex min-h-11 items-center rounded-lg border border-line-2 bg-surface px-4 hover:bg-sunk">Chaos panel</Link>
      </main>
    </div>
  );
}
