export type Lifecycle = "in_effect" | "expired" | "upcoming";

export type Hit = {
  chunkId: string;
  documentId: string;
  versionId: string;
  slug: string;
  title: string;
  office: string;
  departmentId: string;
  topicKey: string;
  heading: string | null;
  content: string;
  url: string | null;
  effectiveFrom: string | null;
  effectiveTo: string | null;
  reviewDue: string | null;
  version: number;
  supersedesVersionId: string | null;
  lifecycle: Lifecycle;
  score: number;
  vecSim: number | null;
};

export type FreshnessKind = "stale" | "conflict" | "superseded" | "expired" | "future_effective" | "undated";

export type Freshness = { kind: FreshnessKind; documentIds: string[]; detail: Record<string, string> };

export type RetrievalResult = {
  hits: Hit[];
  expiredHits: Hit[];
  upcomingHits: Hit[];
  freshness: Freshness[];
  usedEmbedding: boolean;
  coverage: number;
  topSim: number | null;
  answerable: boolean;
  latencyMs: number;
};
