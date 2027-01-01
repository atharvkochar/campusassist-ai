import "server-only";
import { BUNDLED_CONTACTS, type Department } from "@/server/platform/campus";
import type { Contact } from "./contract";

export function toContact(d: Department | { slug: string; name: string; email?: string | null; phone?: string | null; room?: string | null; hours?: string | null }): Contact {
  return { slug: d.slug, name: d.name, email: d.email ?? null, phone: d.phone ?? null, room: d.room ?? null, hours: d.hours ?? null };
}

/** Office contacts: the named department first, then the helpdesk. Works from bundled JSON when the DB is down. */
export function compose(campusSlug: string, depts: Department[], primarySlug?: string): Contact[] {
  const list = depts.length ? depts : (BUNDLED_CONTACTS[campusSlug]?.departments ?? []).map((d) => ({ ...d, id: "", slaHours: 48, isDefault: d.slug === "helpdesk", keywords: [] }));
  const primary = list.find((d) => d.slug === primarySlug);
  const fallback = list.find((d) => d.isDefault) ?? list.find((d) => d.slug === "helpdesk");
  return [primary, fallback].filter((d, i, a): d is Department => !!d && a.findIndex((x) => x?.slug === d.slug) === i).map(toContact);
}

export function helplines(campusSlug: string) {
  return BUNDLED_CONTACTS[campusSlug]?.helplines ?? BUNDLED_CONTACTS.north.helplines;
}
