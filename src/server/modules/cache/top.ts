import "server-only";
import { serviceClient } from "@/server/platform/supabase";
import type { Campus } from "@/server/platform/campus";

/** Most recent cached answers for the campus's current corpus: suggested chips and the traffic-spike fallback. */
export async function topQuestions(campus: Campus, limit = 6): Promise<{ question: string; answerId: string }[]> {
  const { data } = await serviceClient()
    .from("answer_cache")
    .select("question, answer_id, hits, answers!inner(corpus_version)")
    .eq("campus_id", campus.id)
    .eq("answers.corpus_version", campus.corpusVersion)
    .order("hits", { ascending: false })
    .order("created_at", { ascending: false })
    .limit(limit);
  return (data ?? []).map((r) => ({ question: r.question, answerId: r.answer_id }));
}
