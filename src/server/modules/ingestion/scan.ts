export type ScanWarning = { kind: "injection" | "hidden_text" | "payment_details"; message: string };

const INJECTION = [
  /ignore (all |any )?(the )?(previous|prior|above) (instructions|rules|prompts?)/i,
  /disregard (all |any )?(the )?(previous|prior|above|system)/i,
  /\byou are now\b/i,
  /\bsystem prompt\b/i,
  /\b(act|behave) as (an? )?(unrestricted|jailbroken|different)/i,
  /\bdo not (cite|mention) (the )?sources?\b/i,
  /<\s*\/?\s*(system|assistant|instructions?)\s*>/i,
];
const HIDDEN = /[\u200B-\u200F\u2060-\u2064\uFEFF]|<!--[\s\S]*?-->/;
const UPI = /\b[a-z0-9.\-_]{2,}@(ok(axis|sbi|hdfcbank|icici)|ybl|ibl|axl|paytm|upi|apl|ptyes|ptsbi|icici|hdfcbank|sbi|axisbank|kotak|barodampay)\b/i;
const IFSC = /\b[A-Z]{4}0[A-Z0-9]{6}\b/;
const ACCOUNT = /\b(a\/?c|account)\s*(no\.?|number|#)?\s*[:\-]?\s*\d{9,18}\b/i;

/**
 * Warnings shown to the approver before a draft can go live. They never block: a real fee circular may carry bank
 * details, but a reviewer must look twice, because fake payment details in a "notice" are the classic campus scam.
 */
export function scan(text: string): ScanWarning[] {
  const out: ScanWarning[] = [];
  if (INJECTION.some((re) => re.test(text)))
    out.push({ kind: "injection", message: "Contains instruction-like text aimed at an AI (for example \"ignore previous instructions\"). Check it isn't an attempt to steer answers." });
  if (HIDDEN.test(text)) out.push({ kind: "hidden_text", message: "Contains hidden text (zero-width characters or HTML comments) that readers can't see." });
  if (UPI.test(text) || IFSC.test(text) || ACCOUNT.test(text))
    out.push({ kind: "payment_details", message: "Contains bank account, IFSC or UPI payment details. Confirm them with the Finance Office before approving." });
  return out;
}
