import "server-only";
import { serviceClient } from "@/server/platform/supabase";
import { embedQuery } from "./embed";
import { coverage, evaluate } from "./freshness";
import type { Hit, RetrievalResult } from "./types";

export type { Hit, RetrievalResult, Freshness } from "./types";

export const ANSWERABLE_COVERAGE = 0.5;
export const ANSWERABLE_SIM = 0.86;

type Row = {
  chunk_id: string; document_id: string; version_id: string; doc_slug: string; title: string; office: string; department_id: string;
  topic_key: string; heading: string | null; content: string; source_url: string | null; effective_from: string | null;
  effective_to: string | null; review_due: string | null; version: number; supersedes_version_id: string | null;
  lifecycle: Hit["lifecycle"]; score: number; vec_sim: number | null;
};

const toHit = (r: Row): Hit => ({
  chunkId: r.chunk_id, documentId: r.document_id, versionId: r.version_id, slug: r.doc_slug, title: r.title, office: r.office,
  departmentId: r.department_id, topicKey: r.topic_key, heading: r.heading, content: r.content, url: r.source_url,
  effectiveFrom: r.effective_from, effectiveTo: r.effective_to, reviewDue: r.review_due, version: r.version,
  supersedesVersionId: r.supersedes_version_id, lifecycle: r.lifecycle, score: r.score, vecSim: r.vec_sim,
});

export type SearchInput = {
  campusId: string;
  query: string;
  today: string;
  staff?: boolean;
  chaos?: { embeddingsDown?: boolean; retrievalSlowMs?: number };
};

export async function search(input: SearchInput): Promise<RetrievalResult> {
  const t0 = Date.now();
  if (input.chaos?.retrievalSlowMs) await new Promise((r) => setTimeout(r, input.chaos!.retrievalSlowMs));
  const embedding = await embedQuery(input.query, { down: input.chaos?.embeddingsDown });
  const { data, error } = await serviceClient().rpc("hybrid_search", {
    p_campus: input.campusId,
    p_query: input.query,
    p_embedding: embedding ? JSON.stringify(embedding) : null,
    p_today: input.today,
    p_visibility: input.staff ? ["public", "staff"] : ["public"],
    p_limit: 12,
    p_include_expired: true,
  });
  if (error) throw new Error(`retrieval failed: ${error.message}`);
  const ranked = ((data ?? []) as Row[]).map(toHit);
  const hits = ranked.filter((h) => h.lifecycle === "in_effect");
  const expiredHits = ranked.filter((h) => h.lifecycle === "expired");
  const upcomingHits = ranked.filter((h) => h.lifecycle === "upcoming");
  const cov = coverage(input.query, ranked.slice(0, 4).map((h) => `${h.heading ?? ""} ${h.content}`));
  const topSim = ranked.reduce<number | null>((m, h) => (h.vecSim !== null && (m === null || h.vecSim > m) ? h.vecSim : m), null);
  const answerable = ranked.length > 0 && (cov >= ANSWERABLE_COVERAGE || (topSim !== null && topSim >= ANSWERABLE_SIM));
  return {
    hits, expiredHits, upcomingHits, freshness: evaluate(ranked, input.today), usedEmbedding: !!embedding,
    coverage: cov, topSim, answerable, latencyMs: Date.now() - t0,
  };
}

/** Owners of documents (for routing), without routing touching document tables. */
export async function getOwners(documentIds: string[]): Promise<Record<string, string>> {
  if (!documentIds.length) return {};
  const { data } = await serviceClient().from("documents").select("id, owner_department_id").in("id", documentIds);
  return Object.fromEntries((data ?? []).map((d) => [d.id, d.owner_department_id]));
}
