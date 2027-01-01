import { describe, expect, it } from "vitest";
import { search } from "@/server/modules/retrieval/service";
import { inspect } from "@/server/modules/guard/service";
import { campusId, seedDay } from "./helpers";

const q = (text: string, campus = "north") => inspect(text, { campus, otherCampuses: [] }).searchText;

describe("retrieval", () => {
  it("cites the North hostel circular for a North question, Riverside's for Riverside", async () => {
    const T = await seedDay();
    const n = await search({ campusId: await campusId("north"), query: q("When is the hostel fee due?"), today: T });
    const r = await search({ campusId: await campusId("riverside"), query: q("When is the hostel fee due?", "riverside"), today: T });
    expect(n.hits[0].slug).toBe("north-hostel-fee-2026");
    expect(r.hits[0].slug.startsWith("riverside-")).toBe(true);
    expect(r.hits.every((h) => h.slug.startsWith("riverside-"))).toBe(true);
  });

  it("falls back to keyword search when embeddings are down and still finds the circular", async () => {
    const T = await seedDay();
    const res = await search({ campusId: await campusId("north"), query: q("hostel fee last date"), today: T, chaos: { embeddingsDown: true } });
    expect(res.usedEmbedding).toBe(false);
    expect(res.hits.map((h) => h.slug)).toContain("north-hostel-fee-2026");
  });

  it("surfaces the conflict pair and the expired window", async () => {
    const T = await seedDay();
    const north = await campusId("north");
    const conflict = await search({ campusId: north, query: q("What's the last date for course registration?"), today: T });
    expect(conflict.freshness.map((f) => f.kind)).toContain("conflict");
    const expired = await search({ campusId: north, query: q("Can I still register for the supplementary exam?"), today: T });
    expect(expired.expiredHits.map((h) => h.slug)).toContain("north-reexam-registration-window");
  });

  it("does not return staff-only documents to students", async () => {
    const T = await seedDay();
    const res = await search({ campusId: await campusId("north"), query: q("helpdesk escalation matrix"), today: T });
    expect([...res.hits, ...res.expiredHits].map((h) => h.slug)).not.toContain("north-helpdesk-escalation-matrix");
  });
});
