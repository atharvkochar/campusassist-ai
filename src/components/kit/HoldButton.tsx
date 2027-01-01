"use client";
import { useRef, useState } from "react";

/**
 * Press and hold to confirm a destructive action. The fill grows while held; let go early and it drains back.
 * Keyboard: hold Space or Enter. Safer than a confirm dialog and it never interrupts.
 */
export function HoldButton({ onConfirm, children, holdMs = 1200, disabled, className = "" }: { onConfirm: () => void; children: React.ReactNode; holdMs?: number; disabled?: boolean; className?: string }) {
  const [holding, setHolding] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const start = () => {
    if (disabled || timer.current) return;
    setHolding(true);
    timer.current = setTimeout(() => {
      timer.current = null;
      setHolding(false);
      onConfirm();
    }, holdMs);
  };
  const stop = () => {
    if (timer.current) clearTimeout(timer.current);
    timer.current = null;
    setHolding(false);
  };
  return (
    <button
      type="button"
      disabled={disabled}
      onPointerDown={start}
      onPointerUp={stop}
      onPointerLeave={stop}
      onPointerCancel={stop}
      onKeyDown={(e) => {
        if ((e.key === " " || e.key === "Enter") && !e.repeat) {
          e.preventDefault();
          start();
        }
      }}
      onKeyUp={(e) => (e.key === " " || e.key === "Enter") && stop()}
      onContextMenu={(e) => e.preventDefault()}
      className={`relative isolate inline-flex min-h-11 cursor-pointer select-none items-center justify-center gap-2 overflow-hidden whitespace-nowrap rounded-lg border border-danger/40 px-4 text-[15px] font-medium text-danger disabled:cursor-not-allowed disabled:opacity-50 ${className}`}
    >
      <span
        aria-hidden
        className="absolute inset-0 -z-10 origin-left bg-danger-soft"
        style={{ transform: `scaleX(${holding ? 1 : 0})`, transition: holding ? `transform ${holdMs}ms linear` : "transform 320ms cubic-bezier(0.2,0.8,0.2,1)" }}
      />
      {children}
      <span className="sr-only">(press and hold to confirm)</span>
    </button>
  );
}
