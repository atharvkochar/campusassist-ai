/**
 * Single source of time. All campus date logic is done on Asia/Kolkata calendar dates.
 * In EVAL_MODE, a request may pin "now" via the `x-test-now` header (ISO string).
 */
const IST_OFFSET_MIN = 330;

type HeaderBag = { get(name: string): string | null } | undefined;

let frozen: Date | null = null;

export function now(headers?: HeaderBag): Date {
  if (process.env.EVAL_MODE === "1") {
    const h = headers?.get("x-test-now");
    if (h) {
      const d = new Date(h);
      if (!Number.isNaN(d.getTime())) return d;
    }
    if (frozen) return new Date(frozen);
  }
  return new Date();
}

/** test helper (EVAL_MODE only) */
export function freeze(d: Date | null) {
  frozen = d;
}

/** YYYY-MM-DD of the IST calendar day that contains `d`. */
export function istDate(d: Date): string {
  const shifted = new Date(d.getTime() + IST_OFFSET_MIN * 60_000);
  return shifted.toISOString().slice(0, 10);
}

/** Add whole days to a YYYY-MM-DD string. */
export function addDays(ymd: string, days: number): string {
  const [y, m, dd] = ymd.split("-").map(Number);
  const t = Date.UTC(y, m - 1, dd) + days * 86_400_000;
  return new Date(t).toISOString().slice(0, 10);
}

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

/** "15 Jul 2026" for a Date (IST) or a YYYY-MM-DD string. */
export function formatIst(d: Date | string): string {
  const ymd = typeof d === "string" ? d.slice(0, 10) : istDate(d);
  const [y, m, dd] = ymd.split("-").map(Number);
  return `${dd} ${MONTHS[m - 1]} ${y}`;
}

/** Whole days from `fromYmd` to `toYmd` (positive if `to` is later). */
export function daysBetween(fromYmd: string, toYmd: string): number {
  const a = Date.parse(fromYmd + "T00:00:00Z");
  const b = Date.parse(toYmd + "T00:00:00Z");
  return Math.round((b - a) / 86_400_000);
}
