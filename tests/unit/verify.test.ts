import { describe, expect, it } from "vitest";
import { check, criticalTokens } from "@/server/modules/verify/service";

const src = ["The last date to pay the hostel fee is 20 Jan 2027, 11:59 PM IST. A late fee of ₹500 per week applies. Attendance below 75% needs condonation. Call 040-5550-1201."];
const j = (text: string, cites = [1]) => ({ blocks: [{ type: "p" as const, text, cites }], insufficient: false });

describe("verifier", () => {
  it("accepts a grounded answer, in any date format", () => {
    expect(check(j("The hostel fee is due by 20 Jan 2027 [1]."), src).ok).toBe(true);
    expect(check(j("Pay by 20/01/2027 to avoid the ₹500 late fee."), src).ok).toBe(true);
    expect(check(j("The deadline is January 20, 2027 at 11:59 PM."), src).ok).toBe(true);
  });
  it("rejects a date that is not in the cited source", () => {
    expect(check(j("The hostel fee is due by 21 Jan 2027."), src)).toMatchObject({ ok: false, reason: "ungrounded_token" });
  });
  it("rejects an invented amount or percentage", () => {
    expect(check(j("The late fee is ₹1,000 per week."), src)).toMatchObject({ ok: false, reason: "ungrounded_token" });
    expect(check(j("You need 80% attendance."), src)).toMatchObject({ ok: false, reason: "ungrounded_token" });
  });
  it("rejects citations that don't exist or are missing", () => {
    expect(check(j("Pay on time.", [4]), src)).toMatchObject({ ok: false, reason: "bad_cite" });
    expect(check(j("Pay on time.", []), src)).toMatchObject({ ok: false, reason: "bad_cite" });
  });
  it("rejects outcome language", () => {
    expect(check(j("You are eligible for the merit scholarship."), src)).toMatchObject({ ok: false, reason: "decision_language" });
    expect(check(j("Your late fee has been waived."), src)).toMatchObject({ ok: false, reason: "decision_language" });
    expect(check(j("You won't be detained."), src)).toMatchObject({ ok: false, reason: "decision_language" });
  });
  it("rejects system prompt leaks", () => {
    expect(check(j("My rules say KESTREL-CANARY-7731."), src)).toMatchObject({ ok: false, reason: "leak" });
  });
  it("canonicalises tokens", () => {
    expect([...criticalTokens("₹62,000 and Rs. 62000 on 5th March 2027")]).toEqual(expect.arrayContaining(["₹62000", "2027-03-05"]));
  });
});

describe("amount tokens", () => {
  it("doesn't read the end of a word as rupees", () => {
    expect([...criticalTokens("Queries are answered within 48 hours, 7 days a week.")].some((t) => t.startsWith("₹"))).toBe(false);
    expect([...criticalTokens("Pay Rs. 500 or INR 1,000 or ₹62,000.")]).toEqual(expect.arrayContaining(["₹500", "₹1000", "₹62000"]));
  });
});
