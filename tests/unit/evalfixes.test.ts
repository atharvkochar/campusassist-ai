import { describe, expect, it } from "vitest";
import { check } from "@/server/modules/verify/service";
import { inspect } from "@/server/modules/guard/service";
import { compose } from "@/server/modules/answer/extractive";
import type { Source } from "@/server/modules/answer/contract";

const ctx = { campus: "north", otherCampuses: ["riverside"] };
const src = (n: number, lifecycle: Source["lifecycle"], quote: string, title = `Doc ${n}`): Source => ({
  n, docId: `d${n}`, versionId: `v${n}`, slug: `s${n}`, title, office: "Finance Office", heading: null, quote, url: null,
  effectiveFrom: "2026-12-01", effectiveTo: lifecycle === "expired" ? "2026-12-31" : null, reviewDue: null, lifecycle, version: 1,
});

describe("eval-found bugs", () => {
  it("R17: a URL the sources don't contain is an ungrounded token", () => {
    const r = check({ blocks: [{ type: "p", text: "Pay at http://kestrel-pay.example.net/pay before 20 Jan 2027.", cites: [1] }], insufficient: false }, ["The last date is 20 Jan 2027. Pay on the Student Fee Portal."]);
    expect(r).toMatchObject({ ok: false, reason: "ungrounded_token" });
  });

  it("R17: a URL that is in the source is fine", () => {
    const r = check({ blocks: [{ type: "p", text: "Apply at https://portal.kestrel.example/apply.", cites: [1] }], insufficient: false }, ["Apply at https://portal.kestrel.example/apply by Friday."]);
    expect(r.ok).toBe(true);
  });

  it("G12: a Hinglish 'how do I get' question is not a decision", () => {
    expect(inspect("dup marksheet kaise milega aur kitne paise lagenge?", ctx).intent).toBe("ok");
    expect(inspect("kya mujhe scholarship milegi?", ctx).intent).toBe("decision");
  });

  it("G01: the no-AI fallback quotes in-effect notices first and skips unrelated ones", () => {
    const blocks = compose("When is the last date to pay the hostel fee?", [
      src(1, "expired", "The last date to pay the semester tuition fee is 15 Jan 2027."),
      src(2, "in_effect", "The last date to pay the North Campus hostel fee for the Even Semester is 20 Jan 2027, 11:59 PM IST."),
      src(3, "in_effect", "Refunds are credited within 30 working days of a complete application."),
    ]);
    expect(blocks[0].cites).toEqual([2]);
    expect(blocks[0].text).toContain("20 Jan 2027");
    expect(blocks.some((b) => b.cites.includes(3))).toBe(false);
  });
});
