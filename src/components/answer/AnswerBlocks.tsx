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

const DATE_ONLY = new RegExp(`^(?:\\d{1,2}(?:st|nd|rd|th)?\\s(?:${MONTHS})\\s\\d{4}|(?:${MONTHS})\\s\\d{1,2},?\\s\\d{4})$`);
const DAY = 86_400_000;

/** How far a date is from the answer's "as of" day, in words. Only near dates get a note. */
export function urgency(date: string, today?: string): { text: string; soon: boolean } | null {
  if (!today || !DATE_ONLY.test(date)) return null;
  // parsed by hand: Safari's Date.parse rejects "20 Jan 2027"
  const mon = "janfebmaraprmayjunjulaugsepoctnovdec".indexOf(date.match(/[A-Za-z]{3}/)![0].toLowerCase()) / 3;
  const [day, year] = date.match(/\d{4}/) && /^\d/.test(date) ? [parseInt(date), parseInt(date.match(/\d{4}/)![0])] : [parseInt(date.match(/\s(\d{1,2})/)![1]), parseInt(date.match(/\d{4}/)![0])];
  const d = Date.UTC(year, mon, day);
  const t = Date.parse(`${today.slice(0, 10)}T00:00:00Z`);
  if (Number.isNaN(d) || Number.isNaN(t)) return null;
  const n = Math.round((d - t) / DAY);
  if (n > 60 || n < -30) return null;
  if (n === 0) return { text: "today", soon: true };
  if (n === 1) return { text: "tomorrow", soon: true };
  if (n > 1) return { text: `in ${n} days`, soon: n <= 7 };
  if (n === -1) return { text: "passed yesterday", soon: false };
  return { text: `passed ${-n} days ago`, soon: false };
}

/** Wrap checked facts in a highlighter mark; near dates also say how soon they are. Text only: React escapes everything. */
function marked(text: string, on: boolean, today?: string) {
  if (!on) return text;
  const out: React.ReactNode[] = [];
  let last = 0;
  let i = 0;
  for (const m of text.matchAll(FACT)) {
    if (m.index > last) out.push(text.slice(last, m.index));
    const u = urgency(m[0], today);
    out.push(
      <mark key={m.index} className="ca-mark" style={{ ["--i" as string]: i++ }}>
        {m[0]}
      </mark>,
    );
    if (u) out.push(<span key={`u${m.index}`} className={`ml-1 whitespace-nowrap text-[13.5px] font-medium ${u.soon ? "text-warn" : "text-ink-3"}`}>({u.text})</span>);
    last = m.index + m[0].length;
  }
  if (last < text.length) out.push(text.slice(last));
  return out;
}

export function AnswerBlocks({ blocks, sources, onCite, active, today }: { blocks: Block[]; sources: Source[]; onCite: (n: number) => void; active?: number | null; today?: string }) {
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
              {marked(b.text, b.cites.some((n) => valid.has(n)), today)}
              {chips(b)}
            </p>
          ))
        ) : (
          <ul key={gi} className="list-disc space-y-1.5 pl-5 marker:text-ink-3">
            {g.items.map((b, i) => (
              <li key={i}>
                {marked(b.text, b.cites.some((n) => valid.has(n)), today)}
                {chips(b)}
              </li>
            ))}
          </ul>
        ),
      )}
    </div>
  );
}
