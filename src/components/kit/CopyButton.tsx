"use client";
import { useState } from "react";
import { Check, Copy } from "lucide-react";

/** Copies text; the icon morphs to a tick with a blur crossfade and the button pulses once. */
export function CopyButton({ text, label = "Copy", done = "Copied", className = "" }: { text: string; label?: string; done?: string; className?: string }) {
  const [ok, setOk] = useState(false);
  return (
    <button
      type="button"
      onClick={async () => {
        try {
          await navigator.clipboard.writeText(text);
          setOk(true);
          setTimeout(() => setOk(false), 1800);
        } catch {}
      }}
      className={`ca-press inline-flex h-8 cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-lg px-2 text-[13px] hover:bg-sunk ${ok ? "text-ok" : "text-ink-3 hover:text-ink"} ${className}`}
    >
      <span className={`ca-swap ${ok ? "ca-pulse" : ""}`} data-on={ok}>
        <Copy className="size-3.5" aria-hidden />
        <Check className="size-3.5" aria-hidden />
      </span>
      <span aria-live="polite">{ok ? done : label}</span>
    </button>
  );
}
