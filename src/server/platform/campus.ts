import "server-only";
import { serviceClient } from "./supabase";
import northContacts from "../../../seed/contacts/north.json";
import riversideContacts from "../../../seed/contacts/riverside.json";

export type Campus = { id: string; slug: string; name: string; shortName: string; accent: string; isDemo: boolean; corpusVersion: number };
export type Department = { id: string; slug: string; name: string; email: string | null; phone: string | null; room: string | null; hours: string | null; slaHours: number; isDefault: boolean; keywords: string[] };

type BundledContacts = { departments: { slug: string; name: string; email: string; phone: string; room: string; hours: string }[]; helplines: { name: string; number: string; note?: string }[] };
/** Bundled at build time: still works when the database is unreachable. */
export const BUNDLED_CONTACTS: Record<string, BundledContacts> = { north: northContacts as BundledContacts, riverside: riversideContacts as BundledContacts };

const campusCache = new Map<string, { at: number; c: Campus }>();
const deptCache = new Map<string, { at: number; d: Department[] }>();
const TTL = 10_000;

export async function getCampus(slug: string): Promise<Campus | null> {
  const hit = campusCache.get(slug);
  if (hit && Date.now() - hit.at < TTL) return hit.c;
  const { data, error } = await serviceClient().from("campuses").select("*").eq("slug", slug).maybeSingle();
  if (error) {
    if (hit) return hit.c; // serve stale on DB trouble
    throw new Error(`campus lookup failed: ${error.message}`);
  }
  if (!data) return null;
  const c: Campus = { id: data.id, slug: data.slug, name: data.name, shortName: data.short_name, accent: data.accent, isDemo: data.is_demo, corpusVersion: Number(data.corpus_version) };
  campusCache.set(slug, { at: Date.now(), c });
  return c;
}

export async function listCampuses(): Promise<Campus[]> {
  const { data } = await serviceClient().from("campuses").select("*").order("slug");
  return (data ?? []).map((d) => ({ id: d.id, slug: d.slug, name: d.name, shortName: d.short_name, accent: d.accent, isDemo: d.is_demo, corpusVersion: Number(d.corpus_version) }));
}

export function invalidateCampus(slug: string) {
  campusCache.delete(slug);
}

export async function getDepartments(campus: Campus): Promise<Department[]> {
  const hit = deptCache.get(campus.id);
  if (hit && Date.now() - hit.at < 60_000) return hit.d;
  const { data, error } = await serviceClient().from("departments").select("*").eq("campus_id", campus.id).order("name");
  if (error || !data) {
    if (hit) return hit.d;
    return (BUNDLED_CONTACTS[campus.slug]?.departments ?? []).map((d) => ({ id: "", slug: d.slug, name: d.name, email: d.email, phone: d.phone, room: d.room, hours: d.hours, slaHours: 48, isDefault: d.slug === "helpdesk", keywords: [] }));
  }
  const d = data.map((x) => ({ id: x.id, slug: x.slug, name: x.name, email: x.email, phone: x.phone, room: x.room, hours: x.hours, slaHours: x.sla_hours, isDefault: x.is_default, keywords: x.keywords ?? [] }));
  deptCache.set(campus.id, { at: Date.now(), d });
  return d;
}

/** When this campus's notices last changed: the newest approved version. Null when unknown. */
export async function noticesUpdatedAt(campus: Campus): Promise<string | null> {
  const { data } = await serviceClient().from("document_versions").select("approved_at, created_at").eq("campus_id", campus.id).eq("status", "approved").order("approved_at", { ascending: false, nullsFirst: false }).limit(1).maybeSingle();
  return data?.approved_at ?? data?.created_at ?? null;
}
