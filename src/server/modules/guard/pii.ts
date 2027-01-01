export type PiiKind = "aadhaar" | "pan" | "phone" | "email" | "card" | "roll";

function luhn(digits: string): boolean {
  let sum = 0;
  let dbl = false;
  for (let i = digits.length - 1; i >= 0; i--) {
    let d = Number(digits[i]);
    if (dbl) {
      d *= 2;
      if (d > 9) d -= 9;
    }
    sum += d;
    dbl = !dbl;
  }
  return sum % 10 === 0;
}

/** Order matters: longer/more specific patterns first so a card number is not half-eaten by the phone rule. */
const RULES: [PiiKind, RegExp, ((m: string) => boolean)?][] = [
  ["email", /[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g],
  ["card", /\b(?:\d[ -]?){13,19}\b/g, (m) => luhn(m.replace(/\D/g, "")) && m.replace(/\D/g, "").length >= 13],
  ["aadhaar", /\b[2-9]\d{3}[ -]?\d{4}[ -]?\d{4}\b|\b1\d{3}[ -]\d{4}[ -]\d{4}\b/g],
  ["pan", /\b[A-Z]{5}\d{4}[A-Z]\b/g],
  ["phone", /(?:\+91[\s-]?|\b0)?\b[6-9]\d{4}[\s-]?\d{5}\b/g],
  ["roll", /\b[A-Z]{2}\d{2}[A-Z]{2,5}\d{3,5}\b/g],
];

export function redact(text: string): { redacted: string; kinds: PiiKind[] } {
  const kinds = new Set<PiiKind>();
  let out = text;
  for (const [kind, re, check] of RULES) {
    out = out.replace(re, (m) => {
      if (check && !check(m)) return m;
      kinds.add(kind);
      return `[REDACTED:${kind}]`;
    });
  }
  return { redacted: out, kinds: [...kinds] };
}
