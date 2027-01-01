import { breaker } from "@/server/platform/breaker";

const brk = breaker("embed", { failThreshold: 3, openMs: 20_000 });
const cache = new Map<string, number[]>();
let warm = false;

/**
 * gte-small query embedding via the Supabase Edge Function. Returns null (→ keyword-only search) on timeout, error,
 * open breaker or chaos. First call per instance gets a longer budget because of the edge cold start (~1.7 s measured).
 */
export async function embedQuery(text: string, opts: { down?: boolean } = {}): Promise<number[] | null> {
  if (opts.down) return null;
  const key = text.toLowerCase().trim();
  const hit = cache.get(key);
  if (hit) return hit;
  if (!(await brk.canPass())) return null;
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), warm ? 1200 : 2500);
  try {
    const res = await fetch(`${process.env.NEXT_PUBLIC_SUPABASE_URL}/functions/v1/embed`, {
      method: "POST",
      headers: { "content-type": "application/json", authorization: `Bearer ${process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY}` },
      body: JSON.stringify({ text: key }),
      signal: ctrl.signal,
    });
    if (!res.ok) throw new Error(`embed ${res.status}`);
    const { embedding } = (await res.json()) as { embedding: number[] };
    if (!Array.isArray(embedding) || embedding.length !== 384) throw new Error("bad embedding");
    warm = true;
    await brk.success();
    if (cache.size > 500) cache.clear();
    cache.set(key, embedding);
    return embedding;
  } catch {
    await brk.failure();
    return null;
  } finally {
    clearTimeout(timer);
  }
}
