import "server-only";
import { redirect } from "next/navigation";
import { userClient } from "@/server/platform/supabase";
import { getCampus, type Campus } from "@/server/platform/campus";
import { campusForEmail } from "@/lib/campusEmail";

export type Role = "student" | "staff" | "doc_owner" | "campus_admin" | "ops_admin";
export type Membership = { campusId: string; role: Role; departmentId: string | null; displayName: string | null };
export type Viewer = { userId: string; email: string; name: string; memberships: Membership[] };

/** Demo personas (no sign-up for judges). Password comes from DEMO_PERSONA_PASSWORD on the server only. */
export const PERSONAS = {
  "staff-scholarship": { email: "scholarship@north.demo", campus: "north", home: "/north/staff" },
  "staff-finance": { email: "finance@north.demo", campus: "north", home: "/north/staff" },
  "staff-helpdesk": { email: "helpdesk@north.demo", campus: "north", home: "/north/staff" },
  "admin-north": { email: "admin@north.demo", campus: "north", home: "/north/admin" },
  "admin-riverside": { email: "admin@riverside.demo", campus: "riverside", home: "/riverside/admin" },
  "student-north": { email: "aarav@north.kestrel.example", campus: "north", home: "/north/ask" },
  "student-riverside": { email: "kavya@riverside.kestrel.example", campus: "riverside", home: "/riverside/ask" },
} as const;

export function campusFromEmail(email: string): string | null {
  return campusForEmail(email)?.slug ?? null;
}

/** A signed-in student (no staff role; campus from the email domain), or null. */
export async function getStudent(): Promise<{ name: string; email: string; campus: string } | null> {
  const sb = await userClient();
  const { data } = await sb.auth.getUser();
  const email = data.user?.email ?? "";
  const campus = campusFromEmail(email);
  if (!data.user || !campus) return null;
  const name = (data.user.user_metadata?.display_name as string | undefined) ?? email.split("@")[0];
  return { name, email, campus };
}
export type PersonaKey = keyof typeof PERSONAS;

/** Signed-in staff/admin user with their memberships (RLS-scoped read), or null. */
export async function getViewer(): Promise<Viewer | null> {
  const sb = await userClient();
  const { data } = await sb.auth.getUser();
  if (!data.user) return null;
  const { data: rows } = await sb.from("memberships").select("campus_id, role, department_id, display_name").eq("user_id", data.user.id);
  const memberships = (rows ?? []).map((r) => ({ campusId: r.campus_id, role: r.role as Role, departmentId: r.department_id, displayName: r.display_name }));
  return {
    userId: data.user.id,
    email: data.user.email ?? "",
    name: memberships.find((m) => m.displayName)?.displayName ?? (data.user.user_metadata?.display_name as string | undefined) ?? data.user.email ?? "Staff",
    memberships,
  };
}

/**
 * Page guard for staff/admin surfaces. Redirects to the landing page when signed out or lacking a role on this campus.
 * Route handlers should use `viewerFor` and return 401/403 instead of redirecting.
 */
export async function requireRole(campusSlug: string, roles: Role[]): Promise<{ viewer: Viewer; campus: Campus; memberships: Membership[] }> {
  const res = await viewerFor(campusSlug, roles);
  if (!res.ok) redirect(`/signin?reason=${res.reason}`);
  return res;
}

export async function viewerFor(campusSlug: string, roles: Role[]) {
  const campus = await getCampus(campusSlug);
  if (!campus) return { ok: false as const, reason: "campus" as const };
  const viewer = await getViewer();
  if (!viewer) return { ok: false as const, reason: "signed_out" as const };
  const memberships = viewer.memberships.filter((m) => m.campusId === campus.id && roles.includes(m.role));
  if (!memberships.length) return { ok: false as const, reason: "forbidden" as const };
  return { ok: true as const, viewer, campus, memberships };
}
