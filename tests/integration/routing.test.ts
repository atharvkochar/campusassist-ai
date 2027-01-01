import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createCase, drain, getCaseForSession } from "@/server/modules/routing/service";
import { getCampus, type Campus } from "@/server/platform/campus";
import { asPersona, svc } from "./helpers";

const MARK = `rtest-${Date.now()}`;
const SESSION = `rtestsession${Date.now()}`.slice(0, 26);
let north: Campus;

const newCase = (over: Partial<Parameters<typeof createCase>[0]> = {}) =>
  createCase({
    campus: north,
    departmentSlug: "scholarship",
    question: `When will my merit scholarship be credited? ${MARK} ${Math.random()}`,
    consent: true,
    sessionId: SESSION,
    idempotencyKey: `k-${Math.random().toString(36).slice(2)}`,
    chaos: {},
    ...over,
  });

/** Make the outbox row for this ticket ready now (skips the backoff wait). */
async function makeReady(ticketId: string) {
  await svc().from("outbox").update({ next_attempt_at: new Date(Date.now() - 1000).toISOString() }).eq("payload->>ticket_id", ticketId).in("status", ["pending", "retry"]);
}
const ticket = async (id: string) => (await svc().from("tickets").select("*").eq("id", id).single()).data!;
const outboxRow = async (id: string) => (await svc().from("outbox").select("*").eq("payload->>ticket_id", id).single()).data!;

beforeAll(async () => {
  north = (await getCampus("north"))!;
});
afterAll(async () => {
  const { data } = await svc().from("tickets").select("id").eq("campus_id", north.id).like("question_redacted", `%${MARK}%`);
  const ids = (data ?? []).map((t) => t.id);
  for (const id of ids) await svc().from("outbox").delete().eq("payload->>ticket_id", id);
  if (ids.length) await svc().from("tickets").delete().in("id", ids);
});

describe("routing (Option B slice)", () => {
  it("same idempotency key twice → one ticket", async () => {
    const q = `Income certificate for scholarship ${MARK} idem`;
    const a = await newCase({ question: q, idempotencyKey: `idem-${MARK}` });
    const b = await newCase({ question: q, idempotencyKey: `idem-${MARK}` });
    expect(b.id).toBe(a.id);
    expect(a.publicNo).toMatch(/^SCH-\d{5}$/);
    expect(a.departmentName).toBe("Scholarship Cell");
    const { count } = await svc().from("tickets").select("id", { count: "exact", head: true }).eq("campus_id", north.id).like("question_redacted", `%${MARK} idem%`);
    expect(count).toBe(1);
  });

  it("pii in the question is redacted; roll number only in its own column", async () => {
    const c = await newCase({ question: `Call me on 9876543210 about scholarship ${MARK}`, rollNo: "NC22CS1042" });
    const t = await ticket(c.id);
    expect(t.question_redacted).toContain("[REDACTED:phone]");
    expect(t.roll_no).toBe("NC22CS1042");
  });

  it("chaos routing_down → attempts++ and retrying; a fresh case without chaos → delivered", async () => {
    const down = await newCase({ chaos: { routing_down: true } });
    expect((await outboxRow(down.id)).chaos).toMatchObject({ routing_down: true });
    await makeReady(down.id);
    await drain();
    const t1 = await ticket(down.id);
    expect(t1.status).toBe("retrying");
    expect(t1.attempts).toBe(1);
    const ob = await outboxRow(down.id);
    expect(ob.status).toBe("retry");
    expect(ob.attempts).toBe(1);
    expect(new Date(ob.next_attempt_at).getTime()).toBeGreaterThan(Date.now() + 5_000);

    const ok = await newCase();
    await makeReady(ok.id);
    const res = await drain();
    expect(res.claimed).toBeGreaterThanOrEqual(1);
    expect((await ticket(ok.id)).status).toBe("delivered");
    expect((await outboxRow(ok.id)).status).toBe("done");

    const view = await getCaseForSession(north, ok.id, SESSION);
    expect(view?.status).toBe("delivered");
    expect(view?.events.map((e) => e.kind)).toEqual(expect.arrayContaining(["submitted", "delivered"]));
    expect(await getCaseForSession(north, ok.id, "someoneelsesession00000000")).toBeNull();
  });

  it("5 failed deliveries → dead_letter, reassigned to the helpdesk, dead_lettered event", async () => {
    const c = await newCase({ chaos: { routing_down: true } });
    for (let i = 0; i < 5; i++) {
      await makeReady(c.id);
      await drain();
    }
    const t = await ticket(c.id);
    expect(t.status).toBe("dead_letter");
    const { data: dept } = await svc().from("departments").select("slug").eq("id", t.department_id).single();
    expect(dept!.slug).toBe("helpdesk");
    expect((await outboxRow(c.id)).status).toBe("dead");
    const { data: ev } = await svc().from("ticket_events").select("kind").eq("ticket_id", c.id);
    expect(ev!.map((e) => e.kind)).toContain("dead_lettered");
  });

  it("Finance staff cannot read a Scholarship Cell ticket through RLS; Scholarship staff can", async () => {
    const c = await newCase();
    const fin = await asPersona("finance@north.demo");
    const f = await fin.from("tickets").select("id").eq("id", c.id);
    expect(f.data ?? []).toHaveLength(0);
    const sch = await asPersona("scholarship@north.demo");
    const s = await sch.from("tickets").select("id").eq("id", c.id);
    expect(s.data ?? []).toHaveLength(1);
  });
});
