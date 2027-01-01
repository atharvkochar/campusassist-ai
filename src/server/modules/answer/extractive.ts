import type { Block, Source } from "./contract";

const STOP = new Set(
  "the a an and or of to for in on at is are was be by with from what when where which who how can i my me do does did it this that there will shall any last date much many please tell about".split(" "),
);

export function queryTerms(q: string): string[] {
  return [...new Set(q.toLowerCase().normalize("NFKC").split(/[^\p{L}\p{N}]+/u).filter((w) => w.length >= 3 && !STOP.has(w)))];
}

/** Sentences/table rows of a passage, with markdown markers stripped but words left verbatim. */
export function sentences(text: string): string[] {
  return text
    .split(/\n+/)
    .flatMap((line) => {
      const l = line.replace(/^\s*(#+|[-*]|\d+\.)\s+/, "").replace(/\*\*/g, "").trim();
      if (!l || /^\|?\s*:?-{3,}/.test(l)) return [];
      if (l.startsWith("|")) return [l.split("|").map((c) => c.trim()).filter(Boolean).join(" — ")];
      return l.split(/(?<=[.!?])\s+(?=[A-Z₹0-9])/);
    })
    .map((s) => s.trim())
    .filter((s) => s.length >= 12);
}

const WANTS_DATE = /\b(when|date|deadline|last day|due|till|until|kab|tak)\b/i;
const WANTS_AMOUNT = /\b(how much|fee|cost|amount|price|charge|kitna|kitni)\b/i;
const HAS_DATE = /\b\d{1,2}\s+(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\b|\b\d{4}-\d{2}-\d{2}\b/i;
const HAS_AMOUNT = /₹\s?\d|rs\.?\s?\d|\binr\b/i;
const PCT = /\d+(?:\.\d+)?\s?%|\bpercent/i;

export function scoreSentences(question: string, text: string) {
  const terms = queryTerms(question);
  return sentences(text).map((s, i) => {
    const low = s.toLowerCase();
    let score = terms.reduce((n, t) => n + (low.includes(t) ? 1 : 0), 0);
    if (WANTS_DATE.test(question) && HAS_DATE.test(s)) score += 1.5;
    if (WANTS_AMOUNT.test(question) && HAS_AMOUNT.test(s)) score += 1.5;
    if (PCT.test(question) && PCT.test(s)) score += 1.5;
    return { s, score, i };
  });
}

export function bestSentences(question: string, text: string, k = 1, floor = 0.5): string[] {
  return scoreSentences(question, text)
    .sort((a, b) => b.score - a.score || a.i - b.i)
    .slice(0, k)
    .filter((x) => x.score >= floor)
    .sort((a, b) => a.i - b.i)
    .map((x) => x.s);
}

/** A passage must share at least this much with the question to be quoted (eval G01/G41/R29: no unrelated quotes). */
export const RELEVANCE_FLOOR = 2;
const RANK = { in_effect: 0, upcoming: 1, expired: 2 } as const;

/**
 * No-AI answer: the most question-relevant sentences from the top sources, quoted verbatim, each cited.
 * Used when every provider fails, the draft fails verification, or for decision refusals (quoting the rule).
 * In-effect notices come first; expired ones are quoted only when nothing current is relevant; passages below
 * the relevance floor are never quoted. An empty result means "nothing relevant": the caller shows contacts.
 */
export function compose(question: string, sources: Source[], max = 3, floor = RELEVANCE_FLOOR): Block[] {
  const relevant = sources
    .map((s) => ({ s, best: Math.max(0, ...scoreSentences(question, s.quote).map((x) => x.score)) }))
    .filter((x) => x.best >= floor);
  const current = relevant.some((x) => x.s.lifecycle === "in_effect");
  const picked = relevant
    .filter((x) => !(current && x.s.lifecycle === "expired"))
    .sort((a, b) => RANK[a.s.lifecycle] - RANK[b.s.lifecycle] || a.s.n - b.s.n)
    .slice(0, max);
  const blocks: Block[] = [];
  for (const { s } of picked) {
    const text = bestSentences(question, s.quote, 2, floor).join(" ");
    if (text && !blocks.some((b) => b.text === text)) blocks.push({ type: "li", text, cites: [s.n] });
  }
  return blocks;
}
