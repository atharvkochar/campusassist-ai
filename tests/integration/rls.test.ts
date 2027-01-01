import { describe, expect, it } from "vitest";
import { anonSb, asPersona, campusId } from "./helpers";

describe("tenant isolation (RLS)", () => {
  it("a Riverside admin cannot read North's staff-only docs, tickets or audit log", async () => {
    const north = await campusId("north");
    const rv = await asPersona("admin@riverside.demo");
    const staffDocs = await rv.from("documents").select("id").eq("campus_id", north).eq("visibility", "staff");
    expect(staffDocs.data ?? []).toHaveLength(0);
    const tickets = await rv.from("tickets").select("id").eq("campus_id", north);
    expect(tickets.data ?? []).toHaveLength(0);
    const audit = await rv.from("audit_log").select("id").eq("campus_id", north);
    expect(audit.data ?? []).toHaveLength(0);
  });

  it("North campus admin can read North's audit log", async () => {
    const north = await campusId("north");
    const admin = await asPersona("admin@north.demo");
    const audit = await admin.from("audit_log").select("id").eq("campus_id", north).limit(1);
    expect(audit.error).toBeNull();
    expect(audit.data!.length).toBe(1);
  });

  it("browser roles cannot touch server-only tables or RPCs", async () => {
    const anon = anonSb();
    const cache = await anon.from("answer_cache").select("*").limit(1);
    expect(cache.error).not.toBeNull();
    const ins = await anon.from("answer_cache").insert({ campus_id: await campusId("north"), cache_key: "x", answer_id: "x", question: "x" });
    expect(ins.error).not.toBeNull();
    const student = await asPersona("aarav@north.kestrel.example");
    const rpc = await student.rpc("hybrid_search", { p_campus: await campusId("north"), p_query: "fee" });
    expect(rpc.error).not.toBeNull();
    const audit = await student.rpc("write_audit", {
      p_campus: await campusId("north"), p_actor: "x", p_role: "x", p_action: "forged", p_target_type: null, p_target_id: null, p_data: {},
    });
    expect(audit.error).not.toBeNull();
  });
});
