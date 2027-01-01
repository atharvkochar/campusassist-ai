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
  { slug: "north", name: "Kestrel University · North Campus", short_name: "North", accent: "#1f54dd", is_demo: true },
  { slug: "riverside", name: "Kestrel University · Riverside Campus", short_name: "Riverside", accent: "#c2410c", is_demo: false },
];

type DeptSeed = { slug: string; name: string; default: boolean; sla_hours: number; keywords: string[] };
type ContactSeed = { departments: { slug: string; name: string; email: string; phone: string; room: string; hours: string }[] };

const PERSONAS = [
  { email: "student@north.demo", name: "Aarav (student)", roles: [["north", "student", null]] },
  { email: "finance@north.demo", name: "Meera · Finance Office", roles: [["north", "staff", "finance"], ["north", "doc_owner", "finance"]] },
  { email: "scholarship@north.demo", name: "Rahul · Scholarship Cell", roles: [["north", "staff", "scholarship"], ["north", "doc_owner", "scholarship"]] },
  { email: "helpdesk@north.demo", name: "Sana · Helpdesk", roles: [["north", "staff", "helpdesk"]] },
  {
    email: "admin@north.demo",
    name: "Dr. Iyer · Campus admin",
    roles: [["north", "campus_admin", null], ["north", "ops_admin", null], ["north", "staff", "helpdesk"], ["riverside", "campus_admin", null]],
  },
  { email: "admin@riverside.demo", name: "Prof. Das · Riverside admin", roles: [["riverside", "campus_admin", null], ["riverside", "staff", "helpdesk"]] },
  { email: "student@riverside.demo", name: "Kavya (student)", roles: [["riverside", "student", null]] },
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
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
