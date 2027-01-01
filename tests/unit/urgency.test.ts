import { describe, expect, it } from "vitest";
import { urgency } from "@/components/answer/AnswerBlocks";

describe("urgency words on answer dates", () => {
  const today = "2027-01-02";
  it("says how many days are left", () => expect(urgency("20 Jan 2027", today)).toEqual({ text: "in 18 days", soon: false }));
  it("handles US order and ordinals", () => {
    expect(urgency("Jan 20, 2027", today)?.text).toBe("in 18 days");
    expect(urgency("3rd Jan 2027", today)).toEqual({ text: "tomorrow", soon: true });
  });
  it("flags today and the coming week as soon", () => {
    expect(urgency("2 January 2027", today)).toEqual({ text: "today", soon: true });
    expect(urgency("8 Jan 2027", today)).toEqual({ text: "in 6 days", soon: true });
  });
  it("says when a date has passed", () => expect(urgency("28 Dec 2026", today)?.text).toBe("passed 5 days ago"));
  it("stays quiet for far dates, non-dates and unknown today", () => {
    expect(urgency("20 Jun 2027", today)).toBeNull();
    expect(urgency("₹62,000", today)).toBeNull();
    expect(urgency("20 Jan 2027")).toBeNull();
  });
});
