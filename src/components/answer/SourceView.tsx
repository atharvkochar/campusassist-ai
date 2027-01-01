"use client";
import { ExternalLink } from "lucide-react";
import type { Source } from "@/server/modules/answer/contract";
import { fmtDate } from "@/lib/format";

export function LifecycleBadge({ s }: { s: Source }) {
  if (s.lifecycle === "expired")
    return <span className="rounded bg-warn-soft px-1.5 py-0.5 text-[12px] font-medium text-warn">Expired {fmtDate(s.effectiveTo)}</span>;
  if (s.lifecycle === "upcoming")
    return <span className="rounded bg-info-soft px-1.5 py-0.5 text-[12px] font-medium text-info">Starts {fmtDate(s.effectiveFrom)}</span>;
  if (!s.effectiveFrom) return <span className="rounded bg-warn-soft px-1.5 py-0.5 text-[12px] font-medium text-warn">No effective date</span>;
  return <span className="rounded bg-ok-soft px-1.5 py-0.5 text-[12px] font-medium text-ok">In effect</span>;
}

/** One row in the compact source list under an answer. */
export function SourceRow({ s, onOpen, active }: { s: Source; onOpen: () => void; active?: boolean }) {
  return (
    <button type="button" onClick={onOpen} data-focus={active || undefined} className={`ca-press flex w-full cursor-pointer gap-3 rounded-lg px-2 py-2 text-left hover:bg-sunk ${active ? "bg-accent-soft" : ""}`}>
      <span className="mt-0.5 grid size-6 shrink-0 place-items-center rounded border border-line-2 bg-surface text-[12px] font-semibold text-accent tabular">{s.n}</span>
      <span className="min-w-0">
        <span className="block text-[14px] font-medium leading-snug text-ink">{s.title}</span>
        <span className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-[12.5px] text-ink-3">
          <span>{s.office}</span>
          <LifecycleBadge s={s} />
        </span>
      </span>
    </button>
  );
}

/** Full source: who published it, when it applies, the exact passage used. */
export function SourceDetail({ s }: { s: Source }) {
  const section = s.heading?.split(" — ").slice(1).join(" — ");
  const rows: [string, string][] = [
    ["Published by", s.office],
    ["In effect", s.effectiveFrom ? `${fmtDate(s.effectiveFrom)}${s.effectiveTo ? ` to ${fmtDate(s.effectiveTo)}` : " onwards"}` : "No date on the notice"],
    ...(s.reviewDue ? ([["Review due", fmtDate(s.reviewDue)]] as [string, string][]) : []),
    ["Version", `v${s.version}`],
  ];
  return (
    <div className="space-y-4">
      <div>
        <div className="flex flex-wrap items-center gap-2">
          <span className="grid size-6 place-items-center rounded border border-line-2 text-[12px] font-semibold text-accent tabular">{s.n}</span>
          <LifecycleBadge s={s} />
        </div>
        <h3 className="mt-2 text-[16px] font-semibold leading-snug">{s.title}</h3>
        {section ? <p className="text-[13.5px] text-ink-2">Section: {section}</p> : null}
      </div>
      <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1.5 text-[13.5px]">
        {rows.map(([k, v]) => (
          <div key={k} className="contents">
            <dt className="text-ink-3">{k}</dt>
            <dd className="text-ink tabular">{v}</dd>
          </div>
        ))}
      </dl>
      <figure>
        <figcaption className="mb-1.5 text-[13px] font-medium text-ink-2">The passage this answer used</figcaption>
        <blockquote className="max-h-[45dvh] space-y-2.5 overflow-y-auto rounded-lg border-l-[3px] border-marker bg-sunk px-4 py-3.5 font-serif text-[15.5px] leading-[1.6] text-ink">
          <Passage text={s.quote} />
        </blockquote>
      </figure>
      {s.url && /^https?:\/\//.test(s.url) ? (
        <a href={s.url} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1.5 text-sm font-medium text-accent underline underline-offset-2">
          Open the original notice <ExternalLink className="size-3.5" aria-hidden />
        </a>
      ) : null}
    </div>
  );
}

/**
 * Notice text is stored as markdown. Show its structure (tables, headings, bullets) as plain React text nodes:
 * nothing is ever interpreted as HTML.
 */
export function Passage({ text }: { text: string }) {
  const lines = text.split(/\r?\n/);
  const out: React.ReactNode[] = [];
  for (let i = 0; i < lines.length; i++) {
    const l = lines[i].trim();
    if (!l) continue;
    if (l.startsWith("|")) {
      const rows: string[][] = [];
      while (i < lines.length && lines[i].trim().startsWith("|")) {
        const r = lines[i].trim();
        if (!/^\|?\s*:?-{2,}/.test(r)) rows.push(r.replace(/^\||\|$/g, "").split("|").map((c) => c.trim()));
        i++;
      }
      i--;
      const [head, ...body] = rows;
      out.push(
        <div key={i} className="overflow-x-auto">
          <table className="w-full border-collapse text-[13px] tabular">
            <thead>
              <tr>{head?.map((c, j) => <th key={j} className="border-b border-line-2 py-1 pr-3 text-left font-semibold">{c}</th>)}</tr>
            </thead>
            <tbody>
              {body.map((r, k) => (
                <tr key={k}>{r.map((c, j) => <td key={j} className="border-b border-line py-1 pr-3 align-top">{c}</td>)}</tr>
              ))}
            </tbody>
          </table>
        </div>,
      );
    } else if (/^#{1,6}\s/.test(l)) out.push(<p key={i} className="font-semibold">{l.replace(/^#+\s*/, "")}</p>);
    else if (/^[-*]\s/.test(l)) out.push(<p key={i} className="pl-4 -indent-3">• {l.replace(/^[-*]\s*/, "").replace(/\*\*/g, "")}</p>);
    else if (/^[A-Za-z][^:]{0,60}:$/.test(l)) out.push(<p key={i} className="pt-1 font-semibold">{l.slice(0, -1)}</p>);
    else out.push(<p key={i}>{l.replace(/\*\*/g, "")}</p>);
  }
  return <>{out}</>;
}
