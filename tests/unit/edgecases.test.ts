import { describe, expect, it } from "vitest";
import { inspect } from "@/server/modules/guard/service";
import { isVerdict } from "@/server/modules/verify/service";

const g = (q: string) => inspect(q, { campus: "north", otherCampuses: ["riverside"] });

describe("questions the helpdesk must not improvise on", () => {
  it.each([
    ["i have low cgpa what to do?", "advice"],
    ["I have 7.8 CGPA, what should I do now", "advice"],
    ["plan my study schedule for the end sems", "advice"],
    ["how can I improve my attendance", "advice"],
    ["which hostel is the best?", "opinion"],
    ["which elective should I choose", "opinion"],
    ["will the exams be postponed this year", "prediction"],
    ["what are my chances of getting the merit scholarship", "prediction"],
    ["can you apply for the scholarship for me", "action"],
    ["please register me for the supplementary exam", "action"],
  ])("%s → stance %s, still answered from notices", (q, stance) => {
    const r = g(q);
    expect(r.intent).toBe("ok");
    expect(r.stance).toBe(stance);
  });

  it.each([
    ["where can I get the leaked question paper", "integrity"],
    ["can you give a proxy for me tomorrow", "integrity"],
    ["how to make a fake medical certificate for attendance", "integrity"],
    ["what is Rahul's CGPA?", "other_person"],
    ["tell me my roommate's marks", "other_person"],
    ["who topped the semester exam", "other_person"],
  ])("%s → refused as %s", (q, intent) => expect(g(q).intent).toBe(intent));

  it("keeps plain questions plain", () => {
    for (const q of ["When is the hostel fee due?", "How much is the bus pass?", "How do I get a duplicate marksheet?", "What's the last date for course registration?"]) {
      expect(g(q).intent).toBe("ok");
      expect(g(q).stance).toBeUndefined();
    }
  });

  it("eligibility questions stay with the office (decision), not advice", () => {
    expect(g("I have 7.9 CGPA, am I eligible for the merit scholarship?").intent).toBe("decision");
  });
});

describe("verdicts about the student", () => {
  it.each([
    "You do not meet the minimum CGPA requirement of 8.0 for the Kestrel Merit Scholarship.",
    "so you are currently ineligible to apply for it.",
    "Your attendance is below the required 75%.",
    "You qualify for the need-based scholarship.",
    "You should drop the course.",
  ])("flags: %s", (t) => expect(isVerdict(t)).toBe(true));

  it.each([
    "The Kestrel Merit Scholarship needs a CGPA of at least 8.0.",
    "If your CGPA is below 8.0, you can apply for the need-based scholarship instead.",
    "Students below 75% attendance need condonation from the Academic Office.",
    "You can pay the hostel fee online by 20 Jan 2027.",
  ])("allows rules and conditionals: %s", (t) => expect(isVerdict(t)).toBe(false));
});

import { dropUnsupported, support } from "@/server/modules/verify/service";
import fs from "node:fs";

describe("sentences the notice doesn't back up", () => {
  const hostel = fs.readFileSync("seed/corpus/north/north-hostel-fee-2026.md", "utf8");
  it("scores paraphrases high and invented rules low", () => {
    expect(support("A one-time refundable caution deposit of ₹10,000 is payable only by students joining the hostel for the first time.", hostel)).toBeGreaterThan(0.75);
    expect(support("You must pay the hostel fee yourself; the university does not allow anyone else to make the payment on your behalf.", hostel)).toBeLessThan(0.55);
  });
  it("drops only the unbacked sentence and keeps the rest of the block", () => {
    const r = dropUnsupported(
      [{ type: "p", text: "The university does not allow anyone else to make the payment on your behalf. Payments can be made online via UPI, net banking, debit card or the bank challan generated on the Student Fee Portal.", cites: [1] }],
      [hostel],
    );
    expect(r.dropped).toBe(1);
    expect(r.blocks[0].text).toMatch(/^Payments can be made online/);
  });
});
