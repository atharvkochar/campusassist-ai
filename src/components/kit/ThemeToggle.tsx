"use client";
import { useEffect, useState } from "react";
import { Monitor, Moon, Sun } from "lucide-react";

type Theme = "light" | "system" | "dark";
const OPTIONS: { key: Theme; label: string; Icon: typeof Sun }[] = [
  { key: "light", label: "Light", Icon: Sun },
  { key: "system", label: "Match device", Icon: Monitor },
  { key: "dark", label: "Dark", Icon: Moon },
];

function apply(t: Theme) {
  const el = document.documentElement;
  if (t === "system") el.removeAttribute("data-theme");
  else el.setAttribute("data-theme", t);
  try {
    localStorage.setItem("theme", t);
  } catch {}
  window.dispatchEvent(new CustomEvent("themechange", { detail: t }));
}

/**
 * Light / device / dark. The pill glides: its leading edge moves first and the trailing edge catches up.
 */
export function ThemeToggle({ className = "" }: { className?: string }) {
  const [theme, setTheme] = useState<Theme>("light");
  const [right, setRight] = useState(false);
  useEffect(() => {
    try {
      const t = localStorage.getItem("theme");
      if (t === "system" || t === "dark") setTheme(t);
    } catch {}
    const sync = (e: Event) => setTheme((e as CustomEvent<Theme>).detail);
    window.addEventListener("themechange", sync);
    return () => window.removeEventListener("themechange", sync);
  }, []);
  const i = OPTIONS.findIndex((o) => o.key === theme);
  return (
    <div role="radiogroup" aria-label="Colour theme" className={`relative grid grid-cols-3 rounded-full bg-sunk p-0.5 ${className}`}>
      <span
        aria-hidden
        className="absolute top-0.5 bottom-0.5 rounded-full bg-surface shadow-card"
        style={{
          left: `calc(${(i * 100) / 3}% + 2px)`,
          right: `calc(${((2 - i) * 100) / 3}% + 2px)`,
          transition: right
            ? "right 180ms cubic-bezier(0.2,0.8,0.2,1), left 260ms cubic-bezier(0.2,0.8,0.2,1) 60ms"
            : "left 180ms cubic-bezier(0.2,0.8,0.2,1), right 260ms cubic-bezier(0.2,0.8,0.2,1) 60ms",
        }}
      />
      {OPTIONS.map(({ key, label, Icon }) => (
        <button
          key={key}
          type="button"
          role="radio"
          aria-checked={theme === key}
          aria-label={label}
          title={label}
          onClick={() => {
            setRight(OPTIONS.findIndex((o) => o.key === key) > i);
            setTheme(key);
            apply(key);
          }}
          className={`relative z-10 grid size-9 cursor-pointer place-items-center rounded-full transition-colors ${theme === key ? "text-ink" : "text-ink-3 hover:text-ink"}`}
        >
          <Icon className="size-4" aria-hidden />
        </button>
      ))}
    </div>
  );
}

/** Inline script for <head>: applies a saved theme before first paint so pages never flash. */
// Light unless the visitor picked otherwise. <html> ships with data-theme="light"; this runs before paint.
export const THEME_BOOT = `try{var t=localStorage.getItem("theme"),e=document.documentElement;if(t==="dark")e.setAttribute("data-theme","dark");else if(t==="system")e.removeAttribute("data-theme")}catch(e){}`;
