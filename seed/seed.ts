/**
 * Idempotent, date-relative seed. Usage:
 *   npx tsx seed/seed.ts                 # both campuses, T = today (IST)
 *   npx tsx seed/seed.ts --campus north  # nightly sandbox reset
 *   npx tsx seed/seed.ts --T 2027-01-02
 * Never touches audit_log (append-only by design); writes a `seed.reset` audit entry instead.
 */
import { config } from "dotenv";
config({ path: ".env.local" });
import fs from "node:fs";
import path from "node:path";
import matter from "gray-matter";
import { createClient } from "@supabase/supabase-js";
import { istDate } from "../src/server/platform/clock";
import { chunkMarkdown, embedLocal, offsetDate, renderDates, sha256, type Front } from "./lib";

const sb = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SERVICE_ROLE_KEY!, {
  auth: { persistSession: false, autoRefreshToken: false },
});

const args = process.argv.slice(2);
const arg = (k: string) => {
  const i = args.indexOf(`--${k}`);
  return i >= 0 ? args[i + 1] : undefined;
};

const CAMPUSES = [
  { slug: "north", name: "Kestrel University · North Campus", short_name: "North", accent: "#a3162e", is_demo: true },
  { slug: "riverside", name: "Kestrel University · Riverside Campus", short_name: "Riverside", accent: "#1f5f8b", is_demo: false },
];

type DeptSeed = { slug: string; name: string; default: boolean; sla_hours: number; keywords: string[] };
type ContactSeed = { departments: { slug: string; name: string; email: string; phone: string; room: string; hours: string }[] };

const PERSONAS = [
  { email: "aarav@north.kestrel.example", name: "Aarav", roles: [["north", "student", null]] },
  { email: "finance@north.demo", name: "Meera · Finance Office", roles: [["north", "staff", "finance"], ["north", "doc_owner", "finance"]] },
  { email: "scholarship@north.demo", name: "Rahul · Scholarship Cell", roles: [["north", "staff", "scholarship"], ["north", "doc_owner", "scholarship"]] },
  { email: "helpdesk@north.demo", name: "Sana · Helpdesk", roles: [["north", "staff", "helpdesk"], ["north", "doc_owner", "helpdesk"]] },
  {
    email: "admin@north.demo",
    name: "Dr. Iyer · Campus admin",
    roles: [["north", "campus_admin", null], ["north", "ops_admin", null], ["north", "staff", "helpdesk"], ["riverside", "campus_admin", null]],
  },
  { email: "admin@riverside.demo", name: "Prof. Das · Riverside admin", roles: [["riverside", "campus_admin", null], ["riverside", "staff", "helpdesk"]] },
  { email: "kavya@riverside.kestrel.example", name: "Kavya", roles: [["riverside", "student", null]] },
] as const;

async function must<R extends { data: unknown; error: unknown }>(p: PromiseLike<R>, what: string): Promise<NonNullable<R["data"]>> {
  const { data, error } = await p;
  if (error) throw new Error(`${what}: ${JSON.stringify(error)}`);
  return data as NonNullable<R["data"]>;
}

async function ensureUser(email: string, name: string): Promise<string> {
  const password = process.env.DEMO_PERSONA_PASSWORD!;
  const list = await must(sb.auth.admin.listUsers({ page: 1, perPage: 200 }), "listUsers");
  const existing = list.users.find((u) => u.email === email);
  if (existing) {
    await sb.auth.admin.updateUserById(existing.id, { password, user_metadata: { display_name: name } });
    return existing.id;
  }
  const created = await must(
    sb.auth.admin.createUser({ email, password, email_confirm: true, user_metadata: { display_name: name } }),
    `createUser ${email}`,
  );
  return created.user!.id;
}

async function seedCampus(slug: string, T: string) {
  const c = CAMPUSES.find((x) => x.slug === slug)!;
  const campus = await must(
    sb.from("campuses").upsert(c, { onConflict: "slug" }).select().single(),
    "campus upsert",
  ) as { id: string };
  const campusId = campus.id;

  // departments (stable ids via upsert on campus_id,slug)
  const depts: DeptSeed[] = JSON.parse(fs.readFileSync("seed/departments.json", "utf8"));
  const contacts: ContactSeed = JSON.parse(fs.readFileSync(`seed/contacts/${slug}.json`, "utf8"));
  const deptRows = depts.map((d) => {
    const ct = contacts.departments.find((x) => x.slug === d.slug);
    return {
      campus_id: campusId, slug: d.slug, name: ct?.name ?? d.name, email: ct?.email, phone: ct?.phone, room: ct?.room,
      hours: ct?.hours, sla_hours: d.sla_hours, is_default: d.default, keywords: d.keywords,
    };
  });
  const savedDepts = (await must(
    sb.from("departments").upsert(deptRows, { onConflict: "campus_id,slug" }).select("id,slug"),
    "departments",
  )) as { id: string; slug: string }[];
  const deptId = Object.fromEntries(savedDepts.map((d) => [d.slug, d.id]));

  // wipe documents (cascades to versions + chunks). Answers/caches keyed by corpus_version become unreachable.
  await must(sb.from("documents").delete().eq("campus_id", campusId), "wipe docs");
  await must(sb.from("answer_cache").delete().eq("campus_id", campusId), "wipe cache");

  const dir = `seed/corpus/${slug}`;
  const files = fs.readdirSync(dir).filter((f) => f.endsWith(".md"));
  const parsed = files.map((f) => {
    const m = matter(fs.readFileSync(path.join(dir, f), "utf8"));
    return { front: m.data as Front, body: renderDates(m.content, T) };
  });
  const versionIdBySlug: Record<string, string> = {};
  // insert superseded docs first so supersedes links resolve
  parsed.sort((a, b) => Number(!!a.front.supersedes) - Number(!!b.front.supersedes));

  let chunkCount = 0;
  for (const { front, body } of parsed) {
    const doc = (await must(
      sb.from("documents").insert({
        campus_id: campusId, slug: front.id, title: front.title, office: front.office,
        owner_department_id: deptId[front.department] ?? deptId["helpdesk"], topic_key: front.topic_key,
        visibility: front.visibility ?? "public", doc_type: front.doc_type ?? "notice",
      }).select("id").single(),
      `doc ${front.id}`,
    )) as { id: string };
    const version = (await must(
      sb.from("document_versions").insert({
        campus_id: campusId, document_id: doc.id, version: 1, status: "approved",
        effective_from: offsetDate(T, front.effective_from), effective_to: offsetDate(T, front.effective_to),
        review_due: offsetDate(T, front.review_due),
        supersedes_version_id: front.supersedes ? versionIdBySlug[front.supersedes] ?? null : null,
        content: body, content_sha256: sha256(body), source_url: front.url ?? `/docs/${front.id}`,
        approved_at: new Date().toISOString(),
      }).select("id").single(),
      `version ${front.id}`,
    )) as { id: string };
    versionIdBySlug[front.id] = version.id;

    const chunks = chunkMarkdown(front.title, body);
    const rows = [];
    for (const ch of chunks) {
      rows.push({
        campus_id: campusId, document_version_id: version.id, ord: ch.ord, heading: ch.heading, content: ch.content,
        embedding: JSON.stringify(await embedLocal(`${ch.heading}\n${ch.content}`)), embedding_model: "gte-small",
      });
    }
    await must(sb.from("chunks").insert(rows), `chunks ${front.id}`);
    chunkCount += rows.length;
  }

  await sb.rpc("write_audit", {
    p_campus: campusId, p_actor: "system:seed", p_role: "system", p_action: "seed.reset",
    p_target_type: "corpus", p_target_id: slug, p_data: { T, documents: parsed.length, chunks: chunkCount },
  });
  console.log(`✓ ${slug}: ${parsed.length} documents, ${chunkCount} chunks (T=${T})`);
  return { campusId, deptId };
}

async function seedPersonas(ids: Record<string, { campusId: string; deptId: Record<string, string> }>) {
  for (const p of PERSONAS) {
    const uid = await ensureUser(p.email, p.name);
    for (const [campus, role, dept] of p.roles) {
      const c = ids[campus];
      if (!c) continue;
      await must(
        sb.from("memberships").upsert(
          { user_id: uid, campus_id: c.campusId, role, department_id: dept ? c.deptId[dept] : null, display_name: p.name },
          { onConflict: "user_id,campus_id,role" },
        ),
        `membership ${p.email}`,
      );
    }
  }
  console.log(`✓ personas: ${PERSONAS.length}`);
}

/**
 * Demo cases so every office inbox has something to open. Rebuilt on every (nightly) reset:
 * old seed cases are deleted, new ones are created through create_case, then walked through the
 * normal status steps (the DB refuses illegal jumps) and back-dated so the timelines look real.
 */
type DemoCase = { dept: string; q: string; roll?: string; ago: number; stage: "delivered" | "in_progress" | "replied" | "resolved"; reply?: string };
const DEMO_CASES: Record<string, DemoCase[]> = {
  north: [
    { dept: "finance", q: "I paid the semester fee on 20 Dec but the portal still shows it as unpaid. UTR number is with me.", roll: "KU23EE0142", ago: 3, stage: "delivered" },
    { dept: "finance", q: "Can I pay the tuition fee in two instalments this semester? My father's salary comes late this month.", ago: 20, stage: "in_progress" },
    { dept: "finance", q: "I was charged the late fee twice for the same day. How do I get one of them refunded?", roll: "KU22ME0311", ago: 30, stage: "replied", reply: "We've found the double charge and started a refund of ₹500. It reaches your bank account in 5–7 working days. No action needed from you." },
    { dept: "finance", q: "Fee receipt for the odd semester is not downloading from the portal.", ago: 52, stage: "resolved", reply: "Fixed: the receipt is now on the portal under Payments → Receipts." },
    { dept: "scholarship", q: "I have 7.8 CGPA and 74% attendance. Am I still eligible for the merit scholarship this semester?", roll: "KU23CS0188", ago: 2, stage: "delivered" },
    { dept: "scholarship", q: "My need-based scholarship form shows 'documents pending' but I uploaded the income certificate last week.", ago: 6, stage: "in_progress" },
    { dept: "scholarship", q: "The merit scholarship amount hasn't been credited yet. When will it come?", roll: "KU22CS0093", ago: 26, stage: "replied", reply: "This semester's merit scholarships are credited on 25 Jan. Yours is in that batch." },
    { dept: "helpdesk", q: "Which office do I contact to change my registered phone number?", ago: 4, stage: "delivered" },
    { dept: "helpdesk", q: "I lost my student ID card. How do I get a duplicate, and is there a charge?", roll: "KU24EC0027", ago: 18, stage: "replied", reply: "Fill the duplicate ID form at the Student Helpdesk counter (Admin Block, room 12) with a ₹200 fee receipt. The card is ready in 3 working days." },
    { dept: "helpdesk", q: "Is the library open on Sunday during exam week?", ago: 40, stage: "resolved", reply: "Yes, 9 AM to 9 PM on both Sundays of exam week." },
    { dept: "hostel", q: "My roommate and I both want to move to Block C together. Can we apply as a pair?", ago: 8, stage: "delivered" },
    { dept: "examinations", q: "My hall ticket shows the wrong elective subject. Who can correct it before the exam?", roll: "KU23EE0142", ago: 5, stage: "in_progress" },
  ],
  riverside: [
    { dept: "helpdesk", q: "How do I get a bonafide certificate for a bank account?", ago: 5, stage: "delivered" },
    { dept: "finance", q: "The hostel fee and tuition fee were both taken from my account, but I'm a day scholar.", ago: 22, stage: "in_progress" },
  ],
};
const STEPS = ["delivered", "in_progress", "replied", "resolved"] as const;
const STEP_EVENT: Record<(typeof STEPS)[number], { kind: string; note: string }> = {
  delivered: { kind: "delivered", note: "" },
  in_progress: { kind: "started", note: "The office is working on it" },
  replied: { kind: "replied", note: "The office replied" },
  resolved: { kind: "resolved", note: "Marked resolved" },
};

async function seedDemoCases(slug: string, campusId: string, deptId: Record<string, string>) {
  const cases = DEMO_CASES[slug] ?? [];
  if (!cases.length) return;
  await must(sb.from("tickets").delete().eq("campus_id", campusId).like("idempotency_key", "seed-demo:%"), "wipe demo cases");
  const { data: student } = await sb.from("memberships").select("user_id").eq("campus_id", campusId).eq("role", "student").limit(1).maybeSingle();
  const { data: depts } = await sb.from("departments").select("id, slug, name").eq("campus_id", campusId);
  const deptName = Object.fromEntries((depts ?? []).map((d) => [d.slug, d.name]));
  const staffName: Record<string, string> = { finance: "Meera", scholarship: "Rahul", helpdesk: "Sana" };
  let n = 0;
  for (const [i, c] of cases.entries()) {
    if (!deptId[c.dept]) continue;
    const { data, error } = await sb.rpc("create_case", {
      p_campus: campusId, p_department: deptId[c.dept], p_requester: student?.user_id ?? null, p_session: "seed-demo",
      p_question: c.q, p_question_hash: sha256(`seed-demo:${slug}:${i}:${c.q}`), p_answer_id: null, p_roll_no: c.roll ?? null,
      p_consent: true, p_reason: `Your question mentions ${(deptName[c.dept] ?? c.dept).toLowerCase()} topics.`,
      p_confidence: 0.82, p_idem: `seed-demo:${slug}:${i}`, p_dept_slug: c.dept, p_chaos: null,
    });
    if (error) throw new Error(`create_case ${c.dept}: ${error.message}`);
    const ticketId = (data as { ticket_id: string }[])[0].ticket_id;
    await sb.from("outbox").update({ status: "done" }).eq("campus_id", campusId).eq("topic", "route").eq("payload->>ticket_id", ticketId);
    const created = new Date(Date.now() - c.ago * 3600_000);
    let at = created.getTime();
    for (const step of STEPS.slice(0, STEPS.indexOf(c.stage) + 1)) {
      at += step === "delivered" ? 60_000 : Math.min(c.ago * 3600_000 / 4, 6 * 3600_000);
      const patch: Record<string, unknown> = { status: step, updated_at: new Date(at).toISOString() };
      if (step === "replied") patch.reply = c.reply ?? "We've looked into this and replied on your case.";
      await must(sb.from("tickets").update(patch).eq("id", ticketId), `case step ${step}`);
      const ev = STEP_EVENT[step];
      const actor = step === "delivered" ? "system" : `staff:${staffName[c.dept] ?? "Office"}`;
      await must(sb.from("ticket_events").insert({
        campus_id: campusId, ticket_id: ticketId, kind: ev.kind, actor, created_at: new Date(at).toISOString(),
        note: step === "delivered" ? `Delivered to the ${deptName[c.dept] ?? "office"}` : ev.note,
      }), `case event ${step}`);
    }
    const { data: dep } = await sb.from("departments").select("sla_hours").eq("id", deptId[c.dept]).maybeSingle();
    await must(sb.from("tickets").update({ created_at: created.toISOString(), due_at: new Date(created.getTime() + (dep?.sla_hours ?? 48) * 3600_000).toISOString() }).eq("id", ticketId), "case dates");
    await sb.from("ticket_events").update({ created_at: created.toISOString() }).eq("ticket_id", ticketId).eq("kind", "submitted");
    n++;
  }
  console.log(`✓ ${slug}: ${n} demo cases`);
}

async function main() {
  const T = arg("T") ?? istDate(new Date());
  const only = arg("campus");
  const targets = only ? [only] : CAMPUSES.map((c) => c.slug);
  const ids: Record<string, { campusId: string; deptId: Record<string, string> }> = {};
  for (const slug of targets) ids[slug] = await seedCampus(slug, T);
  if (!only) await seedPersonas(ids);
  else {
    // keep persona memberships valid for the reset campus
    const other = CAMPUSES.map((c) => c.slug).filter((s) => s !== only);
    for (const s of other) {
      const { data } = await sb.from("campuses").select("id").eq("slug", s).single();
      const { data: depts } = await sb.from("departments").select("id,slug").eq("campus_id", data!.id);
      ids[s] = { campusId: data!.id, deptId: Object.fromEntries((depts ?? []).map((d) => [d.slug, d.id])) };
    }
    await seedPersonas(ids);
  }
  for (const slug of targets) await seedDemoCases(slug, ids[slug].campusId, ids[slug].deptId);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
