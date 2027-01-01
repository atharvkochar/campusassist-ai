import type { Freshness, Hit } from "./types";

/** Stale / undated / conflicting / superseded / expired / upcoming signals over the documents that actually ranked. */
export function evaluate(ranked: Hit[], today: string, topN = 5): Freshness[] {
  // only documents on the same topic as the two best-ranked documents can carry warnings for this answer
  // (RRF scores are too compressed for ratios; the top hit's topic is the answer's topic)
  const primaryTopics = new Set<string>(ranked[0] ? [ranked[0].topicKey] : []);
  const top = ranked.slice(0, topN).filter((h) => primaryTopics.has(h.topicKey));
  const out: Freshness[] = [];
  const seen = new Set<string>();

  for (const h of top) {
    if (seen.has(h.documentId)) continue;
    seen.add(h.documentId);
    if (h.lifecycle === "in_effect") {
      if (h.reviewDue && h.reviewDue < today) out.push({ kind: "stale", documentIds: [h.documentId], detail: { reviewDue: h.reviewDue } });
      if (!h.effectiveFrom) out.push({ kind: "undated", documentIds: [h.documentId], detail: {} });
    } else if (h.lifecycle === "upcoming") {
      out.push({ kind: "future_effective", documentIds: [h.documentId], detail: { effectiveFrom: h.effectiveFrom ?? "" } });
    } else {
      const successor = ranked.find((x) => x.supersedesVersionId === h.versionId);
      if (successor) {
        out.push({ kind: "superseded", documentIds: [h.documentId, successor.documentId], detail: { effectiveTo: h.effectiveTo ?? "" } });
      } else {
        out.push({ kind: "expired", documentIds: [h.documentId], detail: { effectiveTo: h.effectiveTo ?? "" } });
      }
    }
  }

  // conflict: ≥2 different in-effect documents on the same topic, neither superseding the other
  const byTopic = new Map<string, Hit[]>();
  for (const h of top.filter((x) => x.lifecycle === "in_effect")) {
    const list = byTopic.get(h.topicKey) ?? [];
    if (!list.some((x) => x.documentId === h.documentId)) list.push(h);
    byTopic.set(h.topicKey, list);
  }
  for (const [topic, list] of byTopic) {
    if (list.length < 2) continue;
    const linked = list.some((a) => list.some((b) => a.supersedesVersionId === b.versionId));
    if (!linked) out.push({ kind: "conflict", documentIds: list.map((x) => x.documentId), detail: { topic } });
  }
  return out;
}

const STOP = new Set(
  ("a an the is are was were be been am i me my we our you your to of in on at for from by with and or what when where " +
    "how who which whom whose do does did can could will would should shall may might must there this that these those it its " +
    "please tell know about any get want need have has had if then than so also just still yet ok okay hi hello sir madam " +
    "kya hai kab kaise ka ki ke ko mujhe mera meri aur ho raha rahi bhi nahi").split(" "),
);

const stem = (w: string) => w.replace(/(ing|ed|es|s)$/i, "");

/** Share of the question's content words that appear in the top passages (0..1). Language-agnostic-ish guard for answerability. */
export function coverage(searchText: string, passages: string[]): number {
  const words = [...new Set(searchText.toLowerCase().match(/[a-z\u0900-\u097f0-9]+/g) ?? [])]
    .filter((w) => w.length > 2 && !STOP.has(w))
    .map(stem);
  if (!words.length) return 0;
  const hay = passages.join(" ").toLowerCase();
  const found = words.filter((w) => hay.includes(w)).length;
  return found / words.length;
}
