import { breaker } from "@/server/platform/breaker";
import { ProviderError, type Attempt, type LLMProvider, type LlmJson, type PromptInput } from "./types";

export type LadderChaos = { primaryDown?: boolean; allDown?: boolean };
export type LadderResult = { json: LlmJson | null; provider: string | null; attempts: Attempt[] };

/**
 * Try providers in order. Each has its own breaker (3 failures → open 30 s; a 429 opens it for retry-after) and timeout.
 * The chaos seam sits here, inside the same code path a real outage takes.
 */
export async function runLadder(
  providers: LLMProvider[],
  input: PromptInput,
  opts: { chaos?: LadderChaos; deadlineAt?: number } = {},
): Promise<LadderResult> {
  const attempts: Attempt[] = [];
  let firstAvailable = true;
  for (const p of providers) {
    if (!p.available()) continue;
    const isPrimary = firstAvailable;
    firstAvailable = false;
    const brk = breaker(`llm:${p.name}`, { failThreshold: 3, openMs: 30_000 });
    if (!(await brk.canPass())) {
      attempts.push({ provider: p.name, ok: false, status: "breaker_open", latencyMs: 0 });
      continue;
    }
    const remaining = opts.deadlineAt ? opts.deadlineAt - Date.now() : p.timeoutMs;
    if (remaining < 800) {
      attempts.push({ provider: p.name, ok: false, status: "no_time_left", latencyMs: 0 });
      break;
    }
    const t0 = Date.now();
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), Math.min(p.timeoutMs, remaining));
    try {
      if (opts.chaos?.allDown || (opts.chaos?.primaryDown && isPrimary)) {
        await new Promise((r) => setTimeout(r, 120));
        throw new ProviderError("simulated outage (chaos)", "chaos");
      }
      const json = await p.generate(input, ctrl.signal);
      await brk.success();
      attempts.push({ provider: p.name, ok: true, status: "200", latencyMs: Date.now() - t0 });
      return { json, provider: p.name, attempts };
    } catch (e) {
      const err = e instanceof ProviderError ? e : new ProviderError(String(e), "network");
      attempts.push({ provider: p.name, ok: false, status: String(err.status), latencyMs: Date.now() - t0 });
      // a simulated outage must not poison the real breaker shared by other users
      if (err.status !== "chaos") await brk.failure(err.status === 429 ? err.retryAfterMs ?? 60_000 : undefined);
    } finally {
      clearTimeout(timer);
    }
  }
  return { json: null, provider: null, attempts };
}
