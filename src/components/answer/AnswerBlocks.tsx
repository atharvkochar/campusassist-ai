"use client";
import type { Block, Source } from "@/server/modules/answer/contract";

/**
 * Renders the structured answer. Model output is plain text only: no markdown, no HTML (XSS and phishing links
 * are impossible by construction). A citation chip appears only if its number exists in `sources`.
 */
const MONTHS = "Jan(?:uary)?|Feb(?:ruary)?|Mar(?:ch)?|Apr(?:il)?|May|June?|July?|Aug(?:ust)?|Sep(?:t(?:ember)?)?|Oct(?:ober)?|Nov(?:ember)?|Dec(?:ember)?";
/** Dates, amounts, percentages and times: the same kinds of facts the verifier checks against the notice. */
const FACT = new RegExp(
  [
    `\\b\\d{1,2}(?:st|nd|rd|th)?\\s(?:${MONTHS})\\s\\d{4}\\b`,
    `\\b(?:${MONTHS})\\s\\d{1,2},?\\s\\d{4}\\b`,
    "(?:₹|Rs\\.?\\s?|INR\\s?)\\s?\\d[\\d,]*(?:\\.\\d+)?(?:\\s?(?:lakh|crore))?",
    "\\b\\d+(?:\\.\\d+)?\\s?%",
    "\\b\\d{1,2}:\\d{2}\\s?(?:AM|PM|am|pm)(?:\\sIST)?",
  ].join("|"),
  "g",
);

/** Wrap checked facts in a highlighter mark. Text only: React escapes everything. */
function marked(text: string, on: boolean) {
  if (!on) return text;
  const out: React.ReactNode[] = [];
  let last = 0;
  let i = 0;
  for (const m of text.matchAll(FACT)) {
    if (m.index > last) out.push(text.slice(last, m.index));
    out.push(
      <mark key={m.index} className="ca-mark" style={{ ["--i" as string]: i++ }}>
        {m[0]}
      </mark>,
    );
    last = m.index + m[0].length;
  }
  if (last < text.length) out.push(text.slice(last));
  return out;
}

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
          className={`ca-press ml-1 inline-flex h-5 min-w-5 cursor-pointer translate-y-[-1px] items-center justify-center rounded border px-1 align-middle text-[12px] font-semibold tabular ${active === n ? "border-accent bg-accent text-accent-ink" : "border-line-2 bg-sunk text-accent hover:border-accent"}`}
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
              {marked(b.text, b.cites.some((n) => valid.has(n)))}
              {chips(b)}
            </p>
          ))
        ) : (
          <ul key={gi} className="list-disc space-y-1.5 pl-5 marker:text-ink-3">
            {g.items.map((b, i) => (
              <li key={i}>
                {marked(b.text, b.cites.some((n) => valid.has(n)))}
                {chips(b)}
              </li>
            ))}
          </ul>
        ),
      )}
    </div>
  );
}
