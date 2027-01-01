import { describe, expect, it } from "vitest";
import { embedLocal } from "../../seed/lib";
import { campusId, seedDay, svc } from "./helpers";

const cos = (a: number[], b: number[]) => a.reduce((s, x, i) => s + x * b[i], 0);

describe("seed", () => {
  it("north has the deterministic traps", async () => {
    const north = await campusId("north");
    const T = await seedDay("north");
    const { data } = await svc()
      .from("document_versions")
      .select("effective_to, documents!inner(slug, topic_key)")
      .eq("campus_id", north)
      .eq("status", "approved");
    const rows = data as unknown as { effective_to: string | null; documents: { slug: string; topic_key: string } }[];
    expect(rows.length).toBeGreaterThanOrEqual(20);
    const byTopic = rows.filter((r) => r.documents.topic_key === "course_registration_deadline");
    expect(byTopic.length).toBe(2);
    const { addDays } = await import("@/server/platform/clock");
    expect(rows.some((r) => r.effective_to === addDays(T, -1))).toBe(true);
  });

  it("local and edge gte-small embeddings agree", async () => {
    const local = await embedLocal("hostel fee deadline");
    const res = await fetch(`${process.env.NEXT_PUBLIC_SUPABASE_URL}/functions/v1/embed`, {
      method: "POST",
      headers: { "content-type": "application/json", authorization: `Bearer ${process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY}` },
      body: JSON.stringify({ text: "hostel fee deadline" }),
    });
    const { embedding } = (await res.json()) as { embedding: number[] };
    expect(embedding).toHaveLength(384);
    expect(cos(local, embedding)).toBeGreaterThan(0.99);
  });
});
