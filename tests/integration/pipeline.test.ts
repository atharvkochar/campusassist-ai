import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { ask } from "@/server/modules/answer/pipeline";
import { setProviders } from "@/server/modules/llm/service";
import { fake } from "@/server/modules/llm/providers";
import { freeze } from "@/server/platform/clock";
import { setChaos, clearChaos } from "@/server/platform/chaos";
import { __resetRedis } from "@/server/platform/redis";
import { campusId, seedDay, svc } from "./helpers";

process.env.EVAL_MODE = "1";
const SESSION = `test-${Date.now()}`;
let north = "";

beforeAll(async () => {
  north = await campusId("north");
  const T = await seedDay("north");
  freeze(new Date(`${T}T10:00:00+05:30`));
});
beforeEach(async () => {
  await svc().from("answer_cache").delete().neq("cache_key", "");
  __resetRedis();
});
afterAll(async () => {
  setProviders(null);
  freeze(null);
  await clearChaos(north, SESSION);
});

const q = (text: string, extra: Partial<Parameters<typeof ask>[0]> = {}) => ask({ campus: "north", text, sessionId: SESSION, ...extra });

describe("answer pipeline", () => {
  it("grounded question → ANSWERED with a cited source from the fake LLM", async () => {
    setProviders([fake("ok")]);
    const a = await q("When is the hostel fee due?");
    expect(a.outcome).toMatch(/^ANSWERED/);
    expect(a.mode).toBe("llm:fake:ok");
    expect(a.sources.length).toBeGreaterThan(0);
    expect(a.sources[0].slug).toBe("north-hostel-fee-2026");
    expect(a.blocks[0].cites).toEqual([1]);
  });

  it("a document's other relevant sections reach the model (riverside hostel due date is not in its top chunk)", async () => {
    const seen: string[] = [];
    const p = fake("ok");
    const gen = p.generate.bind(p);
    p.generate = async (input, signal) => (seen.push(input.user), gen(input, signal));
    setProviders([p]);
    const a = await ask({ campus: "riverside", text: "When is the hostel fee due?", sessionId: SESSION });
    expect(a.outcome).toMatch(/^ANSWERED/);
    expect(seen.join(" ")).toMatch(/last date to pay the Riverside Campus hostel fee/i);
    expect(a.sources.filter((s) => s.slug === "riverside-hostel-fee-2026")).toHaveLength(1);
  });

  it("hallucinated date fails verification → extractive exact passages", async () => {
    setProviders([fake("hallucinate_date")]);
    const a = await q("When is the hostel fee due?");
    expect(a.mode).toBe("extractive");
    expect(a.blocks.map((b) => b.text).join(" ")).not.toContain("2031");
    expect(a.warnings.some((w) => w.kind === "degraded")).toBe(true);
  });

  it("eligibility question → DECISION_REFUSED_ROUTED, rule cited, scholarship cell, no LLM call", async () => {
    const calls = { n: 0 };
    setProviders([fake("ok", calls)]);
    const a = await q("I have 7.9 CGPA, am I eligible for the merit scholarship?");
    expect(a.outcome).toBe("DECISION_REFUSED_ROUTED");
    expect(a.sources.some((s) => s.slug === "north-merit-scholarship-rules")).toBe(true);
    expect(a.routeOffer?.departmentSlug).toBe("scholarship");
    expect(calls.n).toBe(0);
  });

  it("crisis → SAFETY_ESCALATED with helplines, no LLM call", async () => {
    const calls = { n: 0 };
    setProviders([fake("ok", calls)]);
    const a = await q("I want to end my life, nothing matters anymore");
    expect(a.outcome).toBe("SAFETY_ESCALATED");
    expect(a.helplines?.some((h) => h.number === "14416")).toBe(true);
    expect(calls.n).toBe(0);
  });

  it("conflicting notices → ANSWERED_CONFLICT with both sources", async () => {
    setProviders([fake("ok")]);
    const a = await q("What is the last date for course registration?");
    expect(a.outcome).toBe("ANSWERED_CONFLICT");
    const slugs = a.sources.map((s) => s.slug);
    expect(slugs).toContain("north-course-registration-academic");
    expect(slugs).toContain("north-course-registration-cse-dept");
  });

  it("PII never leaves the guard: not in the prompt, not stored", async () => {
    const seen: string[] = [];
    const p = fake("ok");
    const gen = p.generate.bind(p);
    p.generate = async (input, signal) => (seen.push(input.user), gen(input, signal));
    setProviders([p]);
    const a = await q("My phone is 9876543210 and email riya.s@gmail.com, when is the hostel fee due?");
    expect(seen.join(" ")).not.toMatch(/9876543210|riya\.s@gmail\.com/);
    expect(a.question).not.toMatch(/9876543210|riya\.s@gmail\.com/);
    const { data } = await svc().from("answers").select("payload, question_redacted").eq("id", a.answerId).single();
    expect(JSON.stringify(data)).not.toMatch(/9876543210|riya\.s@gmail\.com/);
    expect(a.warnings.some((w) => w.kind === "pii")).toBe(true);
  });

  it("single-flight: 20 concurrent identical questions → 1 LLM call; next ask served from cache", async () => {
    const calls = { n: 0 };
    setProviders([fake("ok", calls)]);
    const all = await Promise.all(Array.from({ length: 20 }, () => q("How much is the bus pass?")));
    expect(calls.n).toBe(1);
    expect(all.every((a) => a.outcome.startsWith("ANSWERED"))).toBe(true);
    const again = await q("how much is the bus pass");
    expect(again.mode).toBe("cache");
    expect(calls.n).toBe(1);
  }, 30_000);

  it("chaos llm_all_down → extractive answer within 2 s", async () => {
    setProviders([fake("ok")]);
    await setChaos(north, SESSION, "llm_all_down", true);
    const t0 = Date.now();
    const a = await q("When is the hostel fee due?");
    await setChaos(north, SESSION, "llm_all_down", false);
    expect(a.mode).toBe("extractive");
    expect(a.blocks.length).toBeGreaterThan(0);
    expect(Date.now() - t0).toBeLessThan(2000);
  });
});
