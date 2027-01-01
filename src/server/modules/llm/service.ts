import { fake, gemini, groq, type FakeScript } from "./providers";
import type { LLMProvider } from "./types";

export { runLadder } from "./ladder";
export { buildPrompt, CANARY, parseLlmJson } from "./prompt";
export type { LlmJson, LlmBlock, PromptSource, Attempt } from "./types";

let override: LLMProvider[] | null = null;

/** tests/evals: force a provider list */
export function setProviders(list: LLMProvider[] | null) {
  override = list;
}

/** Provider order from LLM_ORDER (config, not code). `fake` / `fake:<script>` entries for evals. */
export function providers(): LLMProvider[] {
  if (override) return override;
  const order = (process.env.LLM_ORDER ?? "groq-a,groq-b,gemini").split(",").map((s) => s.trim()).filter(Boolean);
  return order.map((name) => {
    if (name === "groq-a") return groq("groq-a", process.env.GROQ_MODEL_A ?? "openai/gpt-oss-120b");
    if (name === "groq-b") return groq("groq-b", process.env.GROQ_MODEL_B ?? "openai/gpt-oss-20b");
    if (name === "gemini") return gemini("gemini", process.env.GEMINI_MODEL ?? "gemini-3.5-flash-lite");
    if (name.startsWith("fake")) return fake((name.split(":")[1] as FakeScript) ?? "ok");
    throw new Error(`unknown provider ${name}`);
  });
}
