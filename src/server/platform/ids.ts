import { ulid } from "ulid";

export const answerId = () => ulid().toLowerCase();
export const traceId = () => ulid().toLowerCase();

const PREFIX: Record<string, string> = {
  finance: "FIN",
  hostel: "HOS",
  scholarship: "SCH",
  examinations: "EXM",
  academic: "ACD",
  transport: "TRN",
  wellbeing: "WEL",
  helpdesk: "HLP",
};

/** SCH-00412 */
export function ticketNo(deptSlug: string, n: number): string {
  return `${PREFIX[deptSlug] ?? "HLP"}-${String(n).padStart(5, "0")}`;
}
