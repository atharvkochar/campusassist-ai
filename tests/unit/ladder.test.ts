import { beforeEach, describe, expect, it } from "vitest";
import { __resetRedis, setRedisDown } from "@/server/platform/redis";
import { runLadder } from "@/server/modules/llm/ladder";
import { fake } from "@/server/modules/llm/providers";
import { buildPrompt, parseLlmJson } from "@/server/modules/llm/prompt";

const input = buildPrompt("When is the hostel fee due?", [
  { n: 1, title: "Hostel Fee Circular", office: "Finance Office", lifecycle: "in_effect", effectiveFrom: "2026-12-12", effectiveTo: null, text: "The last date is 20 Jan 2027. Pay online." },
], "2027-01-01");

const named = (name: string, p: ReturnType<typeof fake>) => ({ ...p, name });

describe("LLM ladder", () => {
  beforeEach(() => {
    __resetRedis();
    setRedisDown(true);
  });

  it("falls through to the next provider when the first fails", async () => {
    const r = await runLadder([named("a", fake("429")), named("b", fake("ok"))], input);
    expect(r.provider).toBe("b");
    expect(r.json?.blocks[0].text).toContain("20 Jan 2027");
    expect(r.attempts.map((a) => a.ok)).toEqual([false, true]);
  });

  it("returns null when every provider fails", async () => {
    const r = await runLadder([named("a", fake("bad_json")), named("b", fake("timeout"))], input);
    expect(r.json).toBeNull();
  });

  it("opens the breaker after 3 failures and skips the provider", async () => {
    const bad = named("flaky", fake("bad_json"));
    for (let i = 0; i < 3; i++) await runLadder([bad], input);
    const r = await runLadder([bad, named("ok", fake("ok"))], input);
    expect(r.attempts[0].status).toBe("breaker_open");
    expect(r.provider).toBe("ok");
  });

  it("chaos: primary down uses secondary; all down returns null; chaos never trips real breakers", async () => {
    const a = named("p1", fake("ok"));
    const b = named("p2", fake("ok"));
    expect((await runLadder([a, b], input, { chaos: { primaryDown: true } })).provider).toBe("p2");
    for (let i = 0; i < 4; i++) expect((await runLadder([a, b], input, { chaos: { allDown: true } })).json).toBeNull();
    expect((await runLadder([a, b], input)).provider).toBe("p1");
  });

  it("parses fenced/extra-text JSON and drops unknown departments", () => {
    const j = parseLlmJson('```json\n{"blocks":[{"type":"p","text":"x","cites":[1]}],"insufficient":false,"department":"nasa"}\n```');
    expect(j.blocks).toHaveLength(1);
    expect(j.department).toBeUndefined();
    expect(() => parseLlmJson("sorry I cannot")).toThrow();
  });
});
