// gte-small query embeddings (384-d, mean pooled, normalised) — built into the Supabase Edge runtime, no external API.
// deno-lint-ignore-file no-explicit-any
const session = new (globalThis as any).Supabase.ai.Session("gte-small");

Deno.serve(async (req: Request) => {
  if (req.method !== "POST") return new Response("POST {text}", { status: 405 });
  let text = "";
  try {
    const body = await req.json();
    text = String(body?.text ?? "").slice(0, 2000);
  } catch {
    return Response.json({ error: "invalid json" }, { status: 400 });
  }
  if (!text.trim()) return Response.json({ error: "empty text" }, { status: 400 });
  const embedding = await session.run(text, { mean_pool: true, normalize: true });
  return Response.json({ embedding: Array.from(embedding as number[]), model: "gte-small" });
});
