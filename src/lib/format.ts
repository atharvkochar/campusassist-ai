const dateFmt = new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "short", year: "numeric", timeZone: "Asia/Kolkata" });
const timeFmt = new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "short", hour: "numeric", minute: "2-digit", timeZone: "Asia/Kolkata" });

/** "15 Jan 2027" — unambiguous month name, IST calendar. Accepts YYYY-MM-DD or ISO timestamps. */
export function fmtDate(d: string | null | undefined): string {
  if (!d) return "";
  const date = /^\d{4}-\d{2}-\d{2}$/.test(d) ? new Date(`${d}T00:00:00+05:30`) : new Date(d);
  return Number.isNaN(date.getTime()) ? d : dateFmt.format(date);
}

export function fmtDateTime(d: string | null | undefined): string {
  if (!d) return "";
  const date = new Date(d);
  return Number.isNaN(date.getTime()) ? d : timeFmt.format(date);
}

export function ago(sec: number): string {
  if (sec < 60) return "a moment";
  if (sec < 3600) return `${Math.round(sec / 60)} min`;
  if (sec < 86400) return `${Math.round(sec / 3600)} h`;
  return `${Math.round(sec / 86400)} days`;
}

/** Client-side mirror of the server's PII kinds, used only for a pre-send notice (the server redacts regardless). */
export function piiHint(text: string): string | null {
  if (/\b\d{4}\s?\d{4}\s?\d{4}\b/.test(text)) return "an Aadhaar-like number";
  if (/\b(?:\d[ -]?){13,19}\b/.test(text)) return "a card number";
  if (/\b[A-Z]{5}\d{4}[A-Z]\b/i.test(text)) return "a PAN";
  if (/(?:\+91[\s-]?)?\b[6-9]\d{9}\b/.test(text)) return "a phone number";
  if (/[\w.+-]+@[\w-]+\.[\w.]+/.test(text)) return "an email address";
  return null;
}
