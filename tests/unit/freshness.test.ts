import { describe, expect, it } from "vitest";
import { coverage, evaluate } from "@/server/modules/retrieval/freshness";
import type { Hit } from "@/server/modules/retrieval/types";

const base: Hit = {
  chunkId: "c", documentId: "d1", versionId: "v1", slug: "s", title: "T", office: "O", departmentId: "dep", topicKey: "hostel_fee",
  heading: null, content: "", url: null, effectiveFrom: "2026-12-01", effectiveTo: null, reviewDue: "2027-03-01", version: 1,
  supersedesVersionId: null, lifecycle: "in_effect", score: 0.03, vecSim: 0.9,
};
const h = (p: Partial<Hit>): Hit => ({ ...base, ...p });
const kinds = (hits: Hit[]) => evaluate(hits, "2027-01-01").map((f) => f.kind).sort();

describe("freshness.evaluate", () => {
  it("flags stale when review date passed and undated when no effective date", () => {
    expect(kinds([h({ reviewDue: "2026-12-20" })])).toEqual(["stale"]);
    expect(kinds([h({ effectiveFrom: null })])).toEqual(["undated"]);
  });
  it("flags conflict for two in-effect docs on one topic that don't supersede each other", () => {
    expect(kinds([h({}), h({ documentId: "d2", versionId: "v2" })])).toEqual(["conflict"]);
  });
  it("superseded vs expired vs upcoming", () => {
    expect(kinds([h({ lifecycle: "expired", effectiveTo: "2026-12-31" }), h({ documentId: "d2", versionId: "v2", supersedesVersionId: "v1" })])).toEqual(["superseded"]);
    expect(kinds([h({ lifecycle: "expired", effectiveTo: "2026-12-31" })])).toEqual(["expired"]);
    expect(kinds([h({}), h({ documentId: "d2", versionId: "v2", lifecycle: "upcoming", effectiveFrom: "2027-01-11" })])).toContain("future_effective");
  });
  it("ignores warnings from documents on unrelated topics", () => {
    expect(kinds([h({}), h({ documentId: "d9", versionId: "v9", topicKey: "other", lifecycle: "expired", score: 0.016 }), h({ documentId: "d8", versionId: "v8", topicKey: "other2", lifecycle: "expired", score: 0.015 })])).toEqual([]);
  });
});

describe("coverage", () => {
  it("measures share of content words present", () => {
    expect(coverage("library wifi password", ["The library is open 8 am to midnight."])).toBeCloseTo(1 / 3, 2);
    expect(coverage("hostel fee deadline", ["Hostel fee deadline is 20 Jan 2027"])).toBe(1);
  });
});
