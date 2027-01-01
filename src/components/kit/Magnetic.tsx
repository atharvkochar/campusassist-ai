"use client";
import { useRef } from "react";

/**
 * Leans toward the cursor; the label leans a little further. Fine pointers only, off under reduced motion.
 */
export function Magnetic({ children, className = "" }: { children: React.ReactNode; className?: string }) {
  const ref = useRef<HTMLSpanElement>(null);
  const move = (e: React.PointerEvent) => {
    const el = ref.current;
    if (!el || e.pointerType !== "mouse" || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const r = el.getBoundingClientRect();
    const dx = (e.clientX - (r.left + r.width / 2)) / r.width;
    const dy = (e.clientY - (r.top + r.height / 2)) / r.height;
    el.style.setProperty("--mx", `${dx * 10}px`);
    el.style.setProperty("--my", `${dy * 8}px`);
  };
  const leave = () => {
    ref.current?.style.setProperty("--mx", "0px");
    ref.current?.style.setProperty("--my", "0px");
  };
  return (
    <span ref={ref} onPointerMove={move} onPointerLeave={leave} className={`ca-magnet inline-block p-3 -m-3 ${className}`}>
      {children}
    </span>
  );
}
