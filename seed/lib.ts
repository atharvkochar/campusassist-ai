import { createHash } from "node:crypto";
import { addDays, formatIst } from "../src/server/platform/clock";

export type Front = {
  id: string;
  title: string;
  office: string;
  department: string;
  topic_key: string;
  visibility: "public" | "staff";
  doc_type: string;
  effective_from?: number | null;
  effective_to?: number | null;
  review_due?: number | null;
  supersedes?: string | null;
  url?: string;
};

/** Replace {{T+19}} / {{T-3}} / {{T}} with "20 Jan 2027" relative to seed day T (YYYY-MM-DD, IST). */
export function renderDates(text: string, T: string): string {
  return text.replace(/\{\{\s*T\s*([+-]\s*\d+)?\s*\}\}/g, (_, off) => formatIst(addDays(T, off ? Number(off.replace(/\s/g, "")) : 0)));
}

export const offsetDate = (T: string, off: number | null | undefined) =>
  off === null || off === undefined ? null : addDays(T, off);

export const sha256 = (s: string) => createHash("sha256").update(s).digest("hex");

export { chunkMarkdown, type Chunk } from "../src/server/modules/ingestion/chunk";

let extractor: ((t: string, o: object) => Promise<{ data: Float32Array }>) | null = null;

/** gte-small, mean pooled + L2 normalised: the same model the `embed` Edge Function serves. */
export async function embedLocal(text: string): Promise<number[]> {
  if (!extractor) {
    const { pipeline } = await import("@huggingface/transformers");
    extractor = (await pipeline("feature-extraction", "Supabase/gte-small", { dtype: "fp32" })) as never;
  }
  const out = await extractor!(text, { pooling: "mean", normalize: true });
  return Array.from(out.data);
}
