import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { ask } from "@/server/modules/answer/pipeline";
import { setProviders } from "@/server/modules/llm/service";
import { fake } from "@/server/modules/llm/providers";
import { approve, ingest, IngestError } from "@/server/modules/ingestion/service";
import { addDays, formatIst, freeze } from "@/server/platform/clock";
import { __resetRedis } from "@/server/platform/redis";
import { campusId, seedDay, svc } from "./helpers";

process.env.EVAL_MODE = "1";
process.env.CACHE_FAKE = "1"; // the invalidation test needs a cached (fake) answer; cleared in afterAll
const MARK = "KU/FIN/2027/ITEST";
const SESSION = `ingest-test-${Date.now()}`;
let north = "";
let T = "";
let finance = "";
let admin = "";
let hostel: { docId: string; versionId: string; effectiveTo: string | null; rowVersion: number } = { docId: "", versionId: "", effectiveTo: null, rowVersion: 1 };
const created: string[] = []; // document_versions to delete
const createdDocs: string[] = []; // documents to delete

async function userId(email: string) {
  const { data } = await svc().auth.admin.listUsers({ page: 1, perPage: 200 });
  return data.users.find((u) => u.email === email)!.id;
}

/** Remove anything a crashed earlier run left behind, and put the seeded hostel circular back the way the seed made it. */
async function cleanup() {
  const sb = svc();
  const { data: leftovers } = await sb.from("document_versions").select("id").eq("campus_id", north).like("content", `%${MARK}%`);
  const ids = [...created, ...(leftovers ?? []).map((r) => r.id)];
  if (ids.length) await sb.from("document_versions").delete().in("id", ids);
  if (createdDocs.length) await sb.from("documents").delete().in("id", createdDocs);
  await sb.from("documents").delete().eq("campus_id", north).like("slug", "itest-%");
  if (hostel.versionId) await sb.from("document_versions").update({ effective_to: hostel.effectiveTo }).eq("id", hostel.versionId);
}

beforeAll(async () => {
  north = await campusId("north");
  T = await seedDay("north");
  freeze(new Date(`${T}T10:00:00+05:30`));
  [finance, admin] = await Promise.all([userId("finance@north.demo"), userId("admin@north.demo")]);
  const { data: doc } = await svc().from("documents").select("id").eq("campus_id", north).eq("slug", "north-hostel-fee-2026").single();
  const { data: v } = await svc().from("document_versions").select("id, effective_to, row_version").eq("document_id", doc!.id).eq("status", "approved").order("version").limit(1).single();
  await cleanup();
  hostel = { docId: doc!.id, versionId: v!.id, effectiveTo: v!.effective_to, rowVersion: v!.row_version };
  __resetRedis();
});

afterAll(async () => {
  await svc().from("answer_cache").delete().neq("cache_key", "");
  delete process.env.CACHE_FAKE;
  await cleanup();
  setProviders(null);
  freeze(null);
});

describe("ingestion", () => {
  it("rejects content that is already uploaded, naming the version and document", async () => {
    const { data: seeded } = await svc().from("document_versions").select("content").eq("id", hostel.versionId).single();
    const err = await ingest({ campus: "north", uploaderId: finance, title: "Copy of the hostel circular", departmentSlug: "finance", effectiveFrom: T, text: seeded!.content }).catch((e) => e);
    expect(err).toBeInstanceOf(IngestError);
    expect((err as IngestError).status).toBe(409);
    expect((err as IngestError).message).toMatch(/Already uploaded as v1 of Hostel Fee Circular 2026-27/);
  });

  it("maker-checker: the uploader cannot approve their own upload (403)", async () => {
    const r = await ingest({
      campus: "north", uploaderId: finance, title: "ITest library notice", slug: `itest-lib-${Date.now()}`, departmentSlug: "finance",
      effectiveFrom: T, text: `# Library notice\n\nRef ${MARK}-A. The reading room opens at 8 AM on weekdays.`,
    });
    created.push(r.versionId);
    createdDocs.push(r.documentId);
    expect(r.status).toBe("draft");
    const err = await approve({ campus: "north", versionId: r.versionId, approverId: finance }).catch((e) => e);
    expect(err).toBeInstanceOf(IngestError);
    expect((err as IngestError).status).toBe(403);
    const { data } = await svc().from("document_versions").select("status").eq("id", r.versionId).single();
    expect(data!.status).toBe("draft");
  });

  it("publishing a superseding hostel circular invalidates the cached hostel answer; the next ask cites the new version", async () => {
    setProviders([fake("ok")]);
    const first = await ask({ campus: "north", text: "When is the hostel fee due?", sessionId: SESSION });
    expect(first.mode).toBe("llm:fake:ok");
    const cached = await svc().from("answer_cache_docs").select("cache_key").eq("campus_id", north).eq("document_id", hostel.docId);
    expect(cached.data!.length).toBeGreaterThan(0);
    const keys = cached.data!.map((r) => r.cache_key);

    const due = formatIst(addDays(T, 30));
    const r = await ingest({
      campus: "north", uploaderId: finance, title: "Hostel Fee Circular 2026-27 (Even Semester)", departmentSlug: "finance",
      effectiveFrom: T, reviewDue: addDays(T, 90), supersedesDocumentId: hostel.docId,
      text: `# Hostel Fee Circular 2026-27 (Even Semester), revised\n\nRef ${MARK}-B. Issued by the Finance Office.\n\n## Last date\n\nThe last date to pay the North Campus hostel fee for the Even Semester is extended to ${due}, 11:59 PM IST.\n\nPay online through the Student Fee Portal.`,
    });
    created.push(r.versionId);
    expect(r.version).toBe(2);
    expect(r.documentId).toBe(hostel.docId);

    const res = await approve({ campus: "north", versionId: r.versionId, approverId: admin });
    expect(res.affectedQuestions.map((q) => q.toLowerCase())).toContain("when is the hostel fee due?");
    const left = await svc().from("answer_cache").select("cache_key").eq("campus_id", north).in("cache_key", keys);
    expect(left.data ?? []).toHaveLength(0);

    const { data: old } = await svc().from("document_versions").select("effective_to").eq("id", hostel.versionId).single();
    expect(old!.effective_to).toBe(addDays(T, -1));

    __resetRedis();
    const next = await ask({ campus: "north", text: "When is the hostel fee due?", sessionId: SESSION });
    // the shared demo DB may have re-cached this popular question since publish; either way it must be the new version
    expect(next.corpusVersion).toBeGreaterThan(first.corpusVersion);
    expect(next.sources.some((s) => s.versionId === r.versionId)).toBe(true);
  });
});
