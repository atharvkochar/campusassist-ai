import { describe, expect, it } from "vitest";
import { addDays } from "@/server/platform/clock";
import { campusId, seedDay, svc } from "./helpers";

describe("in-effect window uses IST calendar dates", () => {
  it("a version ending T-1 is live on T-1 and not on T (but found by the expired pass)", async () => {
    const T = await seedDay("north");
    const north = await campusId("north");
    const q = { p_campus: north, p_query: "re-exam registration window supplementary examination", p_limit: 8 };
    const onLastDay = await svc().rpc("hybrid_search", { ...q, p_today: addDays(T, -1) });
    const dayAfter = await svc().rpc("hybrid_search", { ...q, p_today: T, p_include_expired: false });
    const expiredPass = await svc().rpc("hybrid_search", { ...q, p_today: T, p_include_expired: true });
    type R = { data: { doc_slug: string; lifecycle: string }[] | null };
    const live = (r: R) => (r.data ?? []).filter((x) => x.lifecycle === "in_effect").map((x) => x.doc_slug);
    const expired = (r: R) => (r.data ?? []).filter((x) => x.lifecycle === "expired").map((x) => x.doc_slug);
    expect(live(onLastDay)).toContain("north-reexam-registration-window");
    expect((dayAfter.data ?? []).map((x: { doc_slug: string }) => x.doc_slug)).not.toContain("north-reexam-registration-window");
    expect(expired(expiredPass)).toContain("north-reexam-registration-window");
  });

  it("two approved versions of one document cannot overlap (exclusion constraint)", async () => {
    const north = await campusId("north");
    const { data: doc } = await svc().from("documents").select("id").eq("campus_id", north).eq("slug", "north-hostel-fee-2026").single();
    const res = await svc().from("document_versions").insert({
      campus_id: north, document_id: doc!.id, version: 99, status: "approved", effective_from: "2000-01-01",
      content: "overlap test", content_sha256: "overlap-test-" + Date.now(),
    });
    expect(res.error?.message ?? "").toMatch(/dv_no_overlap|conflicting key/);
  });
});
