import { afterEach, describe, expect, it } from "vitest";
import { addDays, daysBetween, formatIst, istDate, now } from "@/server/platform/clock";

describe("clock", () => {
  afterEach(() => {
    delete process.env.EVAL_MODE;
  });

  it("maps UTC instants to the IST calendar date (midnight IST = 18:30Z)", () => {
    expect(istDate(new Date("2027-01-01T18:29:00Z"))).toBe("2027-01-01");
    expect(istDate(new Date("2027-01-01T18:31:00Z"))).toBe("2027-01-02");
  });

  it("formats dates as '15 Jul 2026'", () => {
    expect(formatIst(new Date("2026-07-15T06:00:00Z"))).toBe("15 Jul 2026");
    expect(formatIst("2027-01-09")).toBe("9 Jan 2027");
  });

  it("does day arithmetic on YYYY-MM-DD", () => {
    expect(addDays("2027-01-01", 19)).toBe("2027-01-20");
    expect(addDays("2027-01-01", -1)).toBe("2026-12-31");
    expect(daysBetween("2027-01-01", "2027-01-20")).toBe(19);
  });

  it("honours x-test-now only in EVAL_MODE", () => {
    const h = new Headers({ "x-test-now": "2030-05-05T00:00:00Z" });
    expect(now(h).getUTCFullYear()).not.toBe(2030);
    process.env.EVAL_MODE = "1";
    expect(now(h).toISOString()).toBe("2030-05-05T00:00:00.000Z");
  });
});
