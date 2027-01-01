/** Display helpers shared by the student case page and the staff inbox. All times shown in IST. */
const dateFmt = new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "short", year: "numeric", timeZone: "Asia/Kolkata" });
const timeFmt = new Intl.DateTimeFormat("en-IN", { hour: "numeric", minute: "2-digit", hour12: true, timeZone: "Asia/Kolkata" });

/** "15 Jan 2027" */
export const fmtDate = (iso: string) => dateFmt.format(new Date(iso));
/** "15 Jan 2027, 10:42 am" */
export const fmtDateTime = (iso: string) => `${dateFmt.format(new Date(iso))}, ${timeFmt.format(new Date(iso))}`;

/** "45m", "5h", "3d" */
export function span(ms: number): string {
  const m = Math.max(0, Math.round(ms / 60_000));
  if (m < 60) return `${m}m`;
  const h = Math.round(m / 60);
  if (h < 48) return `${h}h`;
  return `${Math.round(h / 24)}d`;
}

export type CaseStatus = "submitted" | "retrying" | "delivered" | "in_progress" | "replied" | "resolved" | "dead_letter";

export const STUDENT_STATUS: Record<CaseStatus, string> = {
  submitted: "Received",
  retrying: "Delivery retrying",
  delivered: "Delivered to office",
  in_progress: "Office working",
  replied: "Replied",
  resolved: "Resolved",
  dead_letter: "With the Helpdesk",
};

export const STAFF_STATUS: Record<CaseStatus, string> = {
  submitted: "Submitted",
  retrying: "Delivery retrying",
  delivered: "New",
  in_progress: "In progress",
  replied: "Replied",
  resolved: "Resolved",
  dead_letter: "Delivery failed",
};

/** Colour is never the only signal: every tone is paired with a word. */
export const STATUS_TONE: Record<CaseStatus, string> = {
  submitted: "bg-sunk text-ink-2",
  retrying: "bg-warn-soft text-warn",
  delivered: "bg-info-soft text-info",
  in_progress: "bg-info-soft text-info",
  replied: "bg-ok-soft text-ok",
  resolved: "bg-sunk text-ink-2",
  dead_letter: "bg-warn-soft text-warn",
};
