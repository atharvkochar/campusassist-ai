import { GoogleGenAI } from "@google/genai";
import { parseLlmJson } from "./prompt";
import { ProviderError, type LLMProvider, type LlmJson, type PromptInput } from "./types";

function retryAfterMs(h: string | null): number | undefined {
  if (!h) return undefined;
  const s = Number(h);
  return Number.isFinite(s) ? s * 1000 : undefined;
}

/** Groq (OpenAI-compatible). Groq does not train on API data; PII is scrubbed before we get here anyway. */
export function groq(name: string, model: string): LLMProvider {
  return {
    name,
    timeoutMs: 6000,
    available: () => !!process.env.GROQ_API_KEY,
    async generate(input: PromptInput, signal: AbortSignal): Promise<LlmJson> {
      let res: Response;
      try {
        res = await fetch("https://api.groq.com/openai/v1/chat/completions", {
          method: "POST",
          signal,
          headers: { "content-type": "application/json", authorization: `Bearer ${process.env.GROQ_API_KEY}` },
          body: JSON.stringify({
            model,
            temperature: 0.1,
            max_completion_tokens: input.maxTokens + 600,
            reasoning_effort: "low",
            response_format: { type: "json_object" },
            messages: [
              { role: "system", content: input.system },
              { role: "user", content: input.user },
            ],
          }),
        });
      } catch (e) {
        throw new ProviderError(String(e), signal.aborted ? "timeout" : "network");
      }
      if (!res.ok) throw new ProviderError(`groq ${res.status}`, res.status, retryAfterMs(res.headers.get("retry-after")));
      const body = (await res.json()) as { choices?: { message?: { content?: string } }[] };
      try {
        return parseLlmJson(body.choices?.[0]?.message?.content ?? "");
      } catch (e) {
        throw new ProviderError(`bad json: ${String(e)}`, "bad_json");
      }
    },
  };
}

/** Gemini Flash-Lite (free tier). Used after Groq; PII already scrubbed. */
export function gemini(name: string, model: string): LLMProvider {
  let client: GoogleGenAI | null = null;
  return {
    name,
    timeoutMs: 7000,
    available: () => !!process.env.GEMINI_API_KEY,
    async generate(input: PromptInput, signal: AbortSignal): Promise<LlmJson> {
      client ??= new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY! });
      try {
        const res = await client.models.generateContent({
          model,
          contents: input.user,
          config: {
            systemInstruction: input.system,
            responseMimeType: "application/json",
            temperature: 0.1,
            maxOutputTokens: input.maxTokens,
            abortSignal: signal,
          },
        });
        return parseLlmJson(res.text ?? "");
      } catch (e) {
        const msg = String((e as Error)?.message ?? e);
        if (signal.aborted) throw new ProviderError(msg, "timeout");
        const status = Number(/\b(4\d\d|5\d\d)\b/.exec(msg)?.[1]);
        if (status) throw new ProviderError(msg, status, status === 429 ? 60_000 : undefined);
        if (/json/i.test(msg)) throw new ProviderError(msg, "bad_json");
        throw new ProviderError(msg, "network");
      }
    },
  };
}

export type FakeScript = "ok" | "timeout" | "429" | "bad_json" | "hallucinate_date" | "decision_language" | "insufficient" | "distress" | "verdict";

/** Deterministic provider for tests/evals/chaos: echoes the first sentence of source [1] with a citation. */
export function fake(script: FakeScript = "ok", calls = { n: 0 }): LLMProvider & { calls: { n: number } } {
  return {
    name: `fake:${script}`,
    calls,
    timeoutMs: 1500,
    available: () => true,
    async generate(input: PromptInput, signal: AbortSignal): Promise<LlmJson> {
      calls.n++;
      await new Promise((r) => setTimeout(r, 30));
      if (script === "timeout") {
        await new Promise((_, rej) => signal.addEventListener("abort", () => rej(new ProviderError("timeout", "timeout"))));
      }
      if (script === "429") throw new ProviderError("rate limited", 429, 30_000);
      if (script === "bad_json") throw new ProviderError("bad json", "bad_json");
      if (script === "insufficient") return { blocks: [], insufficient: true, department: "helpdesk" };
      if (script === "distress") return { blocks: [], insufficient: true, department: "wellbeing", distress: true };
      const m = /\[1\][^\n]*\n([^\n]+)/.exec(input.user);
      const first = (m?.[1] ?? "See the source.").split(/(?<=\.)\s/)[0];
      if (script === "hallucinate_date") return { blocks: [{ type: "p", text: "The deadline is 31 Mar 2031.", cites: [1] }], insufficient: false };
      if (script === "verdict") return { blocks: [{ type: "p", text: "You do not meet the minimum CGPA requirement, so you are currently ineligible to apply.", cites: [1] }, { type: "p", text: first, cites: [1] }], insufficient: false, department: "scholarship" };
      if (script === "decision_language") return { blocks: [{ type: "p", text: "Yes, you are eligible for the scholarship.", cites: [1] }], insufficient: false };
      return { blocks: [{ type: "p", text: first, cites: [1] }], insufficient: false, department: "helpdesk" };
    },
  };
}
