"use client";
import { useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { ArrowRight, CornerDownLeft, FileText, MessageCircleQuestion, Search, X } from "lucide-react";

export type SearchItem = { title: string; hint: string; href: string; kind: "page" | "faq" | "question" };

const norm = (s: string) => s.toLowerCase().normalize("NFKD").replace(/[^\p{L}\p{N} ]/gu, " ");

/**
 * Site search. The icon unrolls into a field; results cover pages, FAQ answers and common questions,
 * and anything else becomes a question to CampusAssist on the current campus.
 */
export function SiteSearch({ items, campus = "north" }: { items: SearchItem[]; campus?: string }) {
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState("");
  const [sel, setSel] = useState(0);
  const input = useRef<HTMLInputElement>(null);
  const box = useRef<HTMLDivElement>(null);
  const router = useRouter();

  const results = useMemo(() => {
    const terms = norm(q).split(/\s+/).filter(Boolean);
    const hits = terms.length ? items.filter((i) => terms.every((t) => norm(`${i.title} ${i.hint}`).includes(t))).slice(0, 6) : items.filter((i) => i.kind === "page").slice(0, 4);
    const ask = q.trim().length >= 2 ? [{ title: `Ask: "${q.trim()}"`, hint: "Get an answer from the notices", href: `/${campus}/ask?q=${encodeURIComponent(q.trim())}`, kind: "question" as const }] : [];
    return [...hits, ...ask];
  }, [q, items, campus]);

  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if ((e.key === "k" && (e.metaKey || e.ctrlKey)) || (e.key === "/" && !/input|textarea|select/i.test((e.target as HTMLElement)?.tagName))) {
        e.preventDefault();
        setOpen(true);
      }
    };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, []);
  useEffect(() => {
    if (!open) return;
    input.current?.focus();
    const click = (e: MouseEvent) => !box.current?.contains(e.target as Node) && setOpen(false);
    document.addEventListener("pointerdown", click);
    return () => document.removeEventListener("pointerdown", click);
  }, [open]);

  const go = (href: string) => {
    setOpen(false);
    setQ("");
    router.push(href);
  };

  return (
    <div ref={box} className="relative size-10 shrink-0">
      <div
        className={`absolute top-0 right-0 z-40 flex h-10 items-center overflow-hidden rounded-full border transition-[width,background-color,border-color,box-shadow] duration-300 ease-[cubic-bezier(0.2,0.8,0.2,1)] ${open ? "w-[min(calc(100vw-2.5rem),340px)] border-line-2 bg-surface shadow-card" : "w-10 border-transparent"}`}
      >
        <button
          type="button"
          aria-label="Search"
          aria-expanded={open}
          onClick={() => setOpen((o) => !o)}
          className="grid size-10 shrink-0 cursor-pointer place-items-center rounded-full text-ink-2 hover:bg-sunk hover:text-ink"
        >
          <Search className="size-[18px]" aria-hidden />
        </button>
        <input
          ref={input}
          tabIndex={open ? 0 : -1}
          value={q}
          onChange={(e) => {
            setQ(e.target.value);
            setSel(0);
          }}
          onKeyDown={(e) => {
            if (e.key === "Escape") setOpen(false);
            if (e.key === "ArrowDown") (e.preventDefault(), setSel((s) => Math.min(s + 1, results.length - 1)));
            if (e.key === "ArrowUp") (e.preventDefault(), setSel((s) => Math.max(s - 1, 0)));
            if (e.key === "Enter" && results[sel]) go(results[sel].href);
          }}
          placeholder="Search or ask a question"
          aria-label="Search the site or ask a question"
          role="combobox"
          aria-controls="site-search-results"
          aria-expanded={open && results.length > 0}
          className={`h-full min-w-0 flex-1 bg-transparent pr-3 text-[15px] placeholder:text-ink-3 focus:outline-none transition-opacity duration-200 ${open ? "opacity-100 delay-100" : "opacity-0"}`}
        />
        {open && q ? (
          <button type="button" aria-label="Clear" onClick={() => (setQ(""), setSel(0))} className="mr-1 grid size-8 shrink-0 cursor-pointer place-items-center rounded-full text-ink-3 hover:text-ink">
            <X className="size-4" aria-hidden />
          </button>
        ) : null}
      </div>
      {open && results.length ? (
        <ul id="site-search-results" role="listbox" className="ca-pop absolute top-full right-0 z-50 mt-2 grid w-[min(86vw,380px)] gap-0.5 rounded-2xl border border-line bg-surface p-1.5 shadow-card" style={{ ["--origin" as string]: "top right" }}>
          {results.map((r, i) => {
            const Icon = r.kind === "faq" ? MessageCircleQuestion : r.kind === "question" ? ArrowRight : FileText;
            return (
              <li key={r.href + r.title} role="option" aria-selected={i === sel}>
                <button
                  type="button"
                  onMouseEnter={() => setSel(i)}
                  onClick={() => go(r.href)}
                  className={`flex w-full cursor-pointer items-start gap-3 rounded-xl px-3 py-2.5 text-left ${i === sel ? "bg-accent-soft" : ""}`}
                >
                  <Icon className={`mt-0.5 size-4 shrink-0 ${r.kind === "question" ? "text-accent" : "text-ink-3"}`} aria-hidden />
                  <span className="min-w-0 flex-1">
                    <span className={`block text-[14.5px] ${r.kind === "question" ? "font-semibold text-accent" : "font-medium"}`}>{r.title}</span>
                    <span className="block truncate text-[13px] text-ink-3">{r.hint}</span>
                  </span>
                  {i === sel ? <CornerDownLeft className="mt-1 size-3.5 shrink-0 text-ink-3" aria-hidden /> : null}
                </button>
              </li>
            );
          })}
        </ul>
      ) : null}
    </div>
  );
}
