"use client";
import type { Block, Source } from "@/server/modules/answer/contract";

/**
 * Renders the structured answer. Model output is plain text only: no markdown, no HTML (XSS and phishing links
 * are impossible by construction). A citation chip appears only if its number exists in `sources`.
 */
export function AnswerBlocks({ blocks, sources, onCite, active }: { blocks: Block[]; sources: Source[]; onCite: (n: number) => void; active?: number | null }) {
  const valid = new Set(sources.map((s) => s.n));
  const groups: { type: "p" | "li"; items: Block[] }[] = [];
  for (const b of blocks) {
    const last = groups.at(-1);
    if (b.type === "li" && last?.type === "li") last.items.push(b);
    else groups.push({ type: b.type, items: [b] });
  }
  const chips = (b: Block) =>
    b.cites
      .filter((n, i, a) => valid.has(n) && a.indexOf(n) === i)
      .map((n) => (
        <button
          key={n}
          type="button"
          onClick={() => onCite(n)}
          aria-label={`Source ${n}`}
          className={`ml-1 inline-flex h-5 min-w-5 translate-y-[-1px] items-center justify-center rounded border px-1 align-middle text-[12px] font-semibold tabular ${active === n ? "border-accent bg-accent text-accent-ink" : "border-line-2 bg-sunk text-accent hover:border-accent"}`}
        >
          {n}
        </button>
      ));
  return (
    <div className="space-y-2.5 text-[15.5px] leading-relaxed text-ink">
      {groups.map((g, gi) =>
        g.type === "p" ? (
          g.items.map((b, i) => (
            <p key={`${gi}-${i}`}>
              {b.text}
              {chips(b)}
            </p>
          ))
        ) : (
          <ul key={gi} className="list-disc space-y-1.5 pl-5 marker:text-ink-3">
            {g.items.map((b, i) => (
              <li key={i}>
                {b.text}
                {chips(b)}
              </li>
            ))}
          </ul>
        ),
      )}
    </div>
  );
}
