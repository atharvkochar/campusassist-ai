export type LlmBlock = { type: "p" | "li"; text: string; cites: number[] };

/** The only shape an LLM may return. Anything else is discarded by the pipeline. */
export type LlmJson = {
  blocks: LlmBlock[];
  insufficient: boolean;
  department?: string;
  /** second safety net behind the deterministic crisis lexicon */
  distress?: boolean;
};

export type PromptSource = {
  n: number;
  title: string;
  office: string;
  lifecycle: "in_effect" | "expired" | "upcoming";
  effectiveFrom: string | null;
  effectiveTo: string | null;
  text: string;
};

export type PromptInput = { system: string; user: string; maxTokens: number };

export class ProviderError extends Error {
  constructor(
    message: string,
    public readonly status: number | "timeout" | "network" | "bad_json" | "chaos",
    public readonly retryAfterMs?: number,
  ) {
    super(message);
  }
}

export interface LLMProvider {
  name: string;
  available(): boolean;
  timeoutMs: number;
  generate(input: PromptInput, signal: AbortSignal): Promise<LlmJson>;
}

export type Attempt = { provider: string; ok: boolean; status: string; latencyMs: number };
