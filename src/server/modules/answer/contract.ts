/** The single answer shape rendered by the UI, asserted by tests and evals, persisted for audit/replay. */
export type Outcome =
  | "ANSWERED"
  | "ANSWERED_OUTDATED"
  | "ANSWERED_CONFLICT"
  | "CLARIFY"
  | "DECISION_REFUSED_ROUTED"
  | "PERSONAL_STATUS_ROUTED"
  | "INSUFFICIENT_ROUTED"
  | "SAFETY_ESCALATED"
  | "OUT_OF_SCOPE"
  | "DEGRADED_LINKS_ONLY";

export type Mode = `llm:${string}` | "extractive" | "cache" | "contacts" | "template";

export type Block = { type: "p" | "li"; text: string; cites: number[] };

export type Source = {
  n: number;
  docId: string;
  versionId: string;
  slug: string;
  title: string;
  office: string;
  heading: string | null;
  quote: string;
  url: string | null;
  effectiveFrom: string | null;
  effectiveTo: string | null;
  reviewDue: string | null;
  lifecycle: "in_effect" | "expired" | "upcoming";
  version: number;
};

export type WarningKind =
  | "stale" | "conflict" | "superseded" | "expired" | "future_effective" | "undated" | "degraded" | "language" | "pii" | "partial";

export type Warning = { kind: WarningKind; message: string; refs: number[] };

export type Contact = { slug: string; name: string; email?: string | null; phone?: string | null; room?: string | null; hours?: string | null };

export type RouteOffer = {
  departmentSlug: string;
  departmentName: string;
  reason: string;
  confidence: number;
  alternatives: { slug: string; name: string }[];
};

export type Answer = {
  answerId: string;
  traceId: string;
  campus: string;
  question: string;
  outcome: Outcome;
  mode: Mode;
  blocks: Block[];
  sources: Source[];
  warnings: Warning[];
  routeOffer?: RouteOffer;
  contacts?: Contact[];
  helplines?: { name: string; number: string; note?: string }[];
  clarify?: string[];
  asOf: string;
  corpusVersion: number;
  latencyMs: number;
  lang: "en" | "hi" | "hinglish";
  cache?: { ageSec: number };
  attempts?: { provider: string; ok: boolean; status: string; latencyMs: number }[];
};

export type StreamEvent =
  | { event: "meta"; data: { traceId: string } }
  | { event: "status"; data: { stage: "checking" | "searching" | "writing" | "verifying" | "fallback"; text: string } }
  | { event: "sources"; data: { sources: Source[] } }
  | { event: "done"; data: Answer }
  | { event: "error"; data: { title: string; userMessage: string; status: number } };
