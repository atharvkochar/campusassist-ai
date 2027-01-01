import { beforeAll, describe, expect, it } from "vitest";
import { health, isolationSelfTest, simulateTamper, verifyChain } from "@/server/modules/admin/service";
import { campusId } from "./helpers";

let north = "";
beforeAll(async () => {
  north = await campusId("north");
});

describe("admin console", () => {
  it("the real audit chain verifies; the tamper demo breaks only the shadow copy", async () => {
    const before = await verifyChain(north);
    expect(before.ok).toBe(true);
    expect(before.checked).toBeGreaterThan(0);

    const t = await simulateTamper(north);
    expect(t.ok).toBe(false);
    expect(t.firstBadSeq).toBe(t.tamperedSeq);
    expect(t.firstBadId).not.toBeNull();

    const after = await verifyChain(north);
    expect(after.ok).toBe(true);
  });

  it("isolation self-test: a North persona reads 0 Riverside private rows", async () => {
    const r = await isolationSelfTest();
    expect(r.probes).toHaveLength(5);
    expect(r.ok).toBe(true);
  });

  it("health reports breakers, redis mode, corpus version and queue", async () => {
    const h = await health(north, null);
    expect(h.corpusVersion).toBeGreaterThan(0);
    expect(h.breakers.some((b) => b.name === "embed")).toBe(true);
    expect(["upstash", "memory"]).toContain(h.redisMode);
    expect(h.queue.depth).toBeGreaterThanOrEqual(0);
  });
});
