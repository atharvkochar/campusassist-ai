"use client";
import { useEffect, useState } from "react";

/** One honest line about the one cookie we set. Dismissed once, gone everywhere. */
export function CookieNote() {
  const [show, setShow] = useState(false);
  useEffect(() => {
    try {
      setShow(!localStorage.getItem("cookie-ok"));
    } catch {}
  }, []);
  if (!show) return null;
  return (
    <div role="region" aria-label="Cookie notice" data-print="hide" className="ca-pop fixed inset-x-3 bottom-[max(0.75rem,env(safe-area-inset-bottom))] z-50 mx-auto flex max-w-md items-center gap-4 rounded-2xl bg-charcoal p-3 pl-5 text-on-charcoal shadow-[0_12px_32px_-12px_rgb(0_0_0/0.45)] sm:left-auto sm:right-5 sm:mx-0" style={{ ["--origin" as string]: "bottom right" }}>
      <p className="text-[14px] leading-snug">We set one cookie so the cases you raise stay yours. No ads or tracking.</p>
      <button
        type="button"
        onClick={() => {
          try {
            localStorage.setItem("cookie-ok", "1");
          } catch {}
          setShow(false);
        }}
        className="ca-press min-h-10 shrink-0 cursor-pointer whitespace-nowrap rounded-xl bg-surface px-4 text-[14px] font-semibold text-ink"
      >
        Got it
      </button>
    </div>
  );
}
