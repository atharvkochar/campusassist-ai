import type { Department } from "@/server/platform/campus";
import type { Hit } from "@/server/modules/retrieval/types";
import type { RouteOffer } from "@/server/modules/answer/contract";

/**
 * Pick the office that owns a question. Signals, strongest first:
 * the owning department of the top retrieved document, an explicit domain hint (decision/LLM),
 * department keywords, then the campus default (helpdesk). Deterministic: no LLM call.
 */
export function classify(p: { text: string; depts: Department[]; hits?: Hit[]; hint?: string; answerable?: boolean }): RouteOffer | undefined {
  const { depts } = p;
  if (!depts.length) return undefined;
  const bySlug = new Map(depts.map((d) => [d.slug, d]));
  const byId = new Map(depts.map((d) => [d.id, d]));
  const low = p.text.toLowerCase();
  const scores = new Map<string, { score: number; reason: string }>();
  const bump = (slug: string, score: number, reason: string) => {
    const cur = scores.get(slug);
    if (!cur) return void scores.set(slug, { score, reason });
    if (score > cur.score) cur.reason = reason;
    cur.score = Math.max(cur.score, score) + 0.1; // agreeing signals add a little
  };

  const owners = (p.hits ?? []).slice(0, 4).map((h) => byId.get(h.departmentId)).filter(Boolean) as Department[];
  owners.forEach((d, i) => bump(d.slug, (p.answerable === false ? 0.45 : 0.75) - i * 0.15, i === 0 ? `The matching notice is published by the ${d.name}.` : `Related notice from the ${d.name}.`));
  if (p.hint && bySlug.has(p.hint) && p.hint !== "helpdesk") bump(p.hint, 0.7, `This is handled by the ${bySlug.get(p.hint)!.name}.`);
  for (const d of depts) {
    const hits = d.keywords.filter((k) => k && new RegExp(`\\b${k.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}`, "i").test(low)).length;
    if (hits) bump(d.slug, Math.min(0.55 + 0.1 * hits, 0.8), `Your question mentions ${d.name.toLowerCase()} topics.`);
  }

  const ranked = [...scores.entries()].sort((a, b) => b[1].score - a[1].score);
  const fallback = depts.find((d) => d.isDefault) ?? depts[0];
  const [topSlug, top] = ranked[0] ?? [fallback.slug, { score: 0.3, reason: "Not sure which office owns this, so the helpdesk will triage it." }];
  const dept = bySlug.get(topSlug) ?? fallback;
  const lowConfidence = top.score < 0.5;
  return {
    departmentSlug: lowConfidence ? fallback.slug : dept.slug,
    departmentName: lowConfidence ? fallback.name : dept.name,
    reason: lowConfidence ? "Not sure which office owns this, so the helpdesk will triage it." : top.reason,
    confidence: Math.round(Math.min(top.score, 0.95) * 100) / 100,
    alternatives: ranked
      .map(([s]) => bySlug.get(s)!)
      .concat([fallback])
      .filter((d, i, a) => d && d.slug !== (lowConfidence ? fallback.slug : dept.slug) && a.findIndex((x) => x.slug === d.slug) === i)
      .slice(0, 2)
      .map((d) => ({ slug: d.slug, name: d.name })),
  };
}
