/**
 * Pre-warm the Postgres answer cache with the demo chips / scripted demo questions (both campuses).
 *
 *   npx tsx --conditions=react-server seed/prewarm.ts
 *
 * Runs every question in seed/demo-questions.json once through the LIVE pipeline (real clock, real LLM ladder
 * from LLM_ORDER, no provider override) with a fresh session id. Only verified LLM answers are cached by the
 * pipeline; decision / personal-status / safety / extractive answers are never cached, by design, and are still
 * asked so their latency is visible. Exit 1 only if a question throws.
 *
 * It first clears `answer_cache` for both campuses: an entry written under a pinned eval clock, or by a test run
 * with the fake model (seen 2 Jan 2027: a fake "heading echo" answer cached for "When is the hostel fee due?"),
 * would otherwise be served as a cache hit and never replaced. Pass --keep to skip the clear.
 */
import { config } from "dotenv";
config({ path: ".env.local" });

import { readFileSync } from "node:fs";

const GAP_MS = 1500;
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

async function main() {
  const { ask } = await import("@/server/modules/answer/pipeline");
  const { serviceClient } = await import("@/server/platform/supabase");
  if (!process.argv.includes("--keep")) {
    const sb = serviceClient();
    const { data: camps } = await sb.from("campuses").select("id, slug");
    for (const c of camps ?? []) {
      await sb.from("answer_cache_docs").delete().eq("campus_id", c.id);
      const { error } = await sb.from("answer_cache").delete().eq("campus_id", c.id);
      console.log(error ? `cache clear failed for ${c.slug}: ${error.message}` : `cleared answer cache: ${c.slug}`);
    }
  }
  const questions = JSON.parse(readFileSync("seed/demo-questions.json", "utf8")) as Record<string, string[]>;
  const run = Date.now().toString(36);
  let failed = 0;
  const rows: { campus: string; q: string; outcome: string; mode: string; ms: number }[] = [];

  for (const [campus, list] of Object.entries(questions)) {
    for (const [i, q] of list.entries()) {
      const t0 = Date.now();
      try {
        const a = await ask({ campus, text: q, sessionId: `prewarm-${run}-${campus}-${i}` });
        rows.push({ campus, q, outcome: a.outcome, mode: a.mode, ms: Date.now() - t0 });
        console.log(`${campus.padEnd(9)} ${a.outcome.padEnd(24)} ${a.mode.padEnd(16)} ${String(Date.now() - t0).padStart(5)}ms  ${q}`);
        if (a.mode.startsWith("llm:")) await sleep(GAP_MS);
      } catch (e) {
        failed++;
        console.log(`${campus.padEnd(9)} ERROR ${String(e)}  ${q}`);
      }
    }
  }

  const cacheable = rows.filter((r) => r.mode.startsWith("llm:") && r.outcome.startsWith("ANSWERED")).length;
  const cached = rows.filter((r) => r.mode === "cache").length;
  console.log(`\n${rows.length + failed} questions · ${cacheable} freshly cached (llm) · ${cached} already warm · ${failed} errors`);
  process.exit(failed ? 1 : 0);
}

main().catch((e) => {
  console.error(e);
  process.exit(2);
});
