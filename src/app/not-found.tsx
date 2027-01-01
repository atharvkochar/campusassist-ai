import type { Metadata } from "next";
import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { Brand } from "@/components/shell/Brand";

export const metadata: Metadata = { title: "Page not found" };

export default function NotFound() {
  return (
    <div className="flex min-h-svh flex-col">
      <header className="border-b border-line bg-surface/80">
        <div className="mx-auto flex h-16 max-w-[1440px] items-center px-5 sm:px-8 xl:px-12">
          <Brand />
        </div>
      </header>
      <main id="main" className="mx-auto flex w-full max-w-xl flex-1 flex-col justify-center px-4 py-16">
        <p className="text-sm font-medium text-accent">404</p>
        <h1 className="mt-2 text-[28px] font-bold tracking-tight">This page doesn&apos;t exist</h1>
        <p className="mt-2 text-ink-2">The link may be old, or the campus name may be misspelled. You can still ask your question.</p>
        <div className="mt-8 flex flex-wrap gap-3">
          <Link href="/north/ask" className="ca-press ca-nudge inline-flex min-h-11 items-center gap-2 rounded-lg bg-accent px-5 font-semibold text-accent-ink">
            Ask a question <ArrowRight className="size-4" aria-hidden />
          </Link>
          <Link href="/" className="ca-press inline-flex min-h-11 items-center rounded-lg border border-line-2 bg-surface px-5 font-medium hover:bg-sunk">
            Home
          </Link>
        </div>
      </main>
    </div>
  );
}
