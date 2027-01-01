import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { ask } from "@/server/modules/answer/pipeline";
import { setProviders } from "@/server/modules/llm/service";
import { fake } from "@/server/modules/llm/providers";
import { clearChaos, getChaos, listChaos, setChaos } from "@/server/platform/chaos";
import { freeze } from "@/server/platform/clock";
import { __resetRedis } from "@/server/platform/redis";
import { campusId, seedDay, svc } from "./helpers";

process.env.EVAL_MODE = "1";
const A = `chaos-a-${Date.now()}`;
const B = `chaos-b-${Date.now()}`;
let north = "";
let riverside = "";

beforeAll(async () => {
  [north, riverside] = await Promise.all([campusId("north"), campusId("riverside")]);
  freeze(new Date(`${await seedDay("north")}T10:00:00+05:30`));
  setProviders([fake("ok")]);
  __resetRedis();
});

afterAll(async () => {
  await svc().from("answer_cache").delete().neq("cache_key", "");
  await Promise.all([clearChaos(north, A), clearChaos(north, B), clearChaos(riverside, A)]);
  setProviders(null);
  freeze(null);
});

describe("chaos flags are session-scoped and expire", () => {
  it("session A's llm_all_down does not affect session B", async () => {
    await setChaos(north, A, "llm_all_down", true);
    expect(await getChaos(north, true, A)).toEqual({ llm_all_down: true });
    expect(await getChaos(north, true, B)).toEqual({});

    const a = await ask({ campus: "north", text: "When is the library open on Sundays?", sessionId: A });
    expect(a.mode).toBe("extractive");
    expect(a.warnings.some((w) => w.kind === "degraded")).toBe(true);

    const b = await ask({ campus: "north", text: "When is the library open on Sundays?", sessionId: B });
    expect(b.mode).not.toBe("extractive");
    expect(b.mode).toMatch(/^(llm:|cache)/);
  });

  it("an expired flag is not applied", async () => {
    await setChaos(north, A, "llm_all_down", true);
    await svc().from("feature_flags").update({ expires_at: new Date(Date.now() - 60_000).toISOString() }).eq("campus_id", north).eq("session_id", A);
    expect(await getChaos(north, true, A)).toEqual({});
    expect(await listChaos(north, A)).toEqual([]);
    const a = await ask({ campus: "north", text: "When is the library open on Sundays?", sessionId: A });
    expect(a.mode).not.toBe("extractive");
  });

  it("a flag set 11 minutes ago (10-minute TTL) has lapsed", async () => {
    await setChaos(north, A, "retrieval_slow", true, new Date(Date.now() - 11 * 60_000));
    expect(await getChaos(north, true, A)).toEqual({});
  });

  it("flags never apply on a non-demo campus", async () => {
    await setChaos(riverside, A, "llm_all_down", true);
    expect(await getChaos(riverside, false, A)).toEqual({});
  });
});
