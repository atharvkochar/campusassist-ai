"use client";
import { useState } from "react";
import Link from "next/link";
import { ArrowRight } from "lucide-react";

const CAMPUSES = [
  { slug: "north", name: "North Campus" },
  { slug: "riverside", name: "Riverside Campus" },
];

/** Guests say which campus they're on before asking; signed-in students never see this. */
export function GuestPicker({ className = "", label = "Continue as guest" }: { className?: string; label?: string }) {
  const [open, setOpen] = useState(false);
  return (
    <div className={className}>
      <button
        type="button"
        aria-expanded={open}
        aria-controls="guest-campus"
        onClick={() => setOpen((o) => !o)}
        className="ca-press inline-flex min-h-14 cursor-pointer items-center whitespace-nowrap rounded-2xl border border-line-2 bg-surface px-6 text-[16px] font-semibold text-ink hover:bg-sunk"
      >
        {label}
      </button>
      <div id="guest-campus" className="ca-expand" data-open={open}>
        <div>
          <fieldset className="pt-4" disabled={!open}>
            <legend className="text-[15px] font-medium text-ink-2">Which campus are you on?</legend>
            <div className="mt-2.5 flex flex-wrap gap-2">
              {CAMPUSES.map((c) => (
                <Link
                  key={c.slug}
                  href={`/${c.slug}/ask`}
                  tabIndex={open ? 0 : -1}
                  className="ca-press ca-nudge inline-flex min-h-11 items-center gap-2 rounded-xl bg-accent-soft px-4 text-[15px] font-semibold text-accent hover:bg-accent hover:text-accent-ink"
                >
                  {c.name} <ArrowRight className="size-4" aria-hidden />
                </Link>
              ))}
            </div>
          </fieldset>
        </div>
      </div>
    </div>
  );
}
