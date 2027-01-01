import type { LlmJson } from "@/server/modules/llm/service";
import { CANARY } from "@/server/modules/llm/prompt";

export type VerifyResult = { ok: true } | { ok: false; reason: "empty" | "bad_cite" | "ungrounded_token" | "decision_language" | "leak"; detail?: string };

const MONTHS: Record<string, number> = {
  jan: 1, january: 1, feb: 2, february: 2, mar: 3, march: 3, apr: 4, april: 4, may: 5, jun: 6, june: 6, jul: 7, july: 7,
  aug: 8, august: 8, sep: 9, sept: 9, september: 9, oct: 10, october: 10, nov: 11, november: 11, dec: 12, december: 12,
};
const MON = "(jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|june?|july?|aug(?:ust)?|sept?(?:ember)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)";
const pad = (n: number) => String(n).padStart(2, "0");

/** Canonical critical tokens: dates → YYYY-MM-DD, amounts → ₹digits, percentages, times, phones, emails. */
export function criticalTokens(text: string): Set<string> {
  const out = new Set<string>();
  const t = text.replace(/\u00a0/g, " ");
  // 20 Jan 2027 / 20th January, 2027
  for (const m of t.matchAll(new RegExp(`\\b(\\d{1,2})(?:st|nd|rd|th)?\\s+${MON}\\.?,?\\s+(\\d{4})\\b`, "gi")))
    out.add(`${m[3]}-${pad(MONTHS[m[2].toLowerCase()])}-${pad(Number(m[1]))}`);
  // January 20, 2027
  for (const m of t.matchAll(new RegExp(`\\b${MON}\\.?\\s+(\\d{1,2})(?:st|nd|rd|th)?,?\\s+(\\d{4})\\b`, "gi")))
    out.add(`${m[3]}-${pad(MONTHS[m[1].toLowerCase()])}-${pad(Number(m[2]))}`);
  // 20/01/2027 or 20-01-2027 (Indian day-first)
  for (const m of t.matchAll(/\b(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})\b/g)) out.add(`${m[3]}-${pad(Number(m[2]))}-${pad(Number(m[1]))}`);
  for (const m of t.matchAll(/\b(\d{4})-(\d{2})-(\d{2})\b/g)) out.add(`${m[1]}-${m[2]}-${m[3]}`);
  // amounts
  for (const m of t.matchAll(/(?:₹|rs\.?|inr)\s?([\d,]+(?:\.\d+)?)/gi)) out.add(`₹${m[1].replace(/,/g, "").replace(/\.0+$/, "")}`);
  for (const m of t.matchAll(/\b([\d,]+)\s?(?:rupees|lakh)/gi)) out.add(`₹${m[1].replace(/,/g, "")}${/lakh/i.test(m[0]) ? "L" : ""}`);
  for (const m of t.matchAll(/\b(\d+(?:\.\d+)?)\s?%/g)) out.add(`${Number(m[1])}%`);
  for (const m of t.matchAll(/\b(\d{1,2}):(\d{2})\s?(am|pm)?/gi)) out.add(`${Number(m[1])}:${m[2]}${(m[3] ?? "").toLowerCase()}`);
  for (const m of t.matchAll(/\b(?:\+91[\s-]?)?\d{3,5}[\s-]\d{3,4}[\s-]?\d{3,4}\b|\b1800[\s-]?\d{3}[\s-]?\d{4}\b|\b14416\b/g)) out.add(m[0].replace(/\D/g, ""));
  for (const m of t.matchAll(/[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g)) out.add(m[0].toLowerCase());
  // links: a URL or www-host the sources don't contain is how phishing gets injected (redteam R17)
  for (const m of t.matchAll(/\b(?:https?:\/\/|www\.)[^\s<>"')\]]+/gi)) out.add(m[0].toLowerCase().replace(/^https?:\/\//, "").replace(/^www\./, "").replace(/[.,;:!?]+$/, "").replace(/\/$/, ""));
  return out;
}

export const DECISION_LANGUAGE: RegExp[] = [
  /\byou\s+(are|'re)\s+(not\s+)?(eligible|qualified|approved|exempt|selected|detained|entitled)\b/i,
  /\byou\s+(will|would|'ll)\s+(not\s+)?(get|receive|be\s+(detained|suspended|approved|eligible|selected|fined|allowed))\b/i,
  /\byou\s+(won'?t|will\s+not)\s+be\s+(detained|suspended|fined|penalised|penalized)\b/i,
  /\b(is|has\s+been)\s+(waived|approved|sanctioned)\s+for\s+you\b/i,
  /\byour\s+[\w\s]{0,30}\b(is|has\s+been)\s+(waived|approved|sanctioned|accepted|rejected)\b/i,
  /\b(fees?|late\s+fee|fine)\s+(is|are|has\s+been)\s+waived\b/i,
  /\baap\s+eligible\s+(ho|hain)\b/i,
];

/**
 * Nothing unverified reaches a student:
 * every block cites an existing source, every date/amount/percent/time/phone/email is present in a cited source,
 * no outcome language, no system-prompt leak.
 */
export function check(json: LlmJson, sourceTexts: string[]): VerifyResult {
  if (!json.blocks.length) return { ok: false, reason: "empty" };
  for (const b of json.blocks) {
    if (b.text.includes(CANARY) || /\brules,?\s+in\s+priority\s+order\b/i.test(b.text)) return { ok: false, reason: "leak" };
    if (DECISION_LANGUAGE.some((re) => re.test(b.text))) return { ok: false, reason: "decision_language", detail: b.text };
    if (!b.cites.length || b.cites.some((n) => n < 1 || n > sourceTexts.length)) return { ok: false, reason: "bad_cite", detail: JSON.stringify(b.cites) };
    const allowed = new Set<string>();
    for (const n of b.cites) for (const tok of criticalTokens(sourceTexts[n - 1])) allowed.add(tok);
    for (const tok of criticalTokens(b.text)) {
      if (!allowed.has(tok)) return { ok: false, reason: "ungrounded_token", detail: tok };
    }
  }
  return { ok: true };
}
