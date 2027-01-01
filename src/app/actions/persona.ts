"use server";
import { redirect } from "next/navigation";
import { serviceClient, userClient } from "@/server/platform/supabase";
import { PERSONAS, campusFromEmail, type PersonaKey } from "@/server/auth/session";

export type SignInState = { error?: string; email?: string };

/** Where an account lands: admins go to the console, office staff to their inbox, students to their campus. */
async function homeFor(userId: string, email: string): Promise<string | null> {
  const { data } = await serviceClient().from("memberships").select("role, campuses(slug)").eq("user_id", userId);
  const rows = (data ?? []) as unknown as { role: string; campuses: { slug: string } | null }[];
  const admin = rows.find((r) => r.role === "campus_admin" || r.role === "ops_admin");
  if (admin?.campuses) return `/${admin.campuses.slug}/admin`;
  const staff = rows.find((r) => r.role === "staff" || r.role === "doc_owner");
  if (staff?.campuses) return `/${staff.campuses.slug}/staff`;
  const campus = campusFromEmail(email);
  return campus ? `/${campus}/ask` : null;
}

/** Only same-site paths: never let ?next= send someone to another site. */
function safeNext(v: FormDataEntryValue | null): string | null {
  const s = typeof v === "string" ? v : "";
  return s.startsWith("/") && !s.startsWith("//") && !s.startsWith("/\\") ? s : null;
}

/** Email + password sign-in. The account's role decides where it lands. */
export async function signInWithEmail(_prev: SignInState, form: FormData): Promise<SignInState> {
  const email = String(form.get("email") ?? "").trim().toLowerCase();
  const password = String(form.get("password") ?? "");
  const student = form.get("kind") === "student";
  if (!email || !password) return { error: "Enter your email and password.", email };
  if (student && !campusFromEmail(email))
    return { error: "Use your Kestrel college email: it ends in @north.kestrel.example or @riverside.kestrel.example.", email };
  const sb = await userClient();
  await sb.auth.signOut({ scope: "local" }).catch(() => undefined);
  const { data, error } = await sb.auth.signInWithPassword({ email, password });
  if (error || !data.user) return { error: student ? "That college email and password don't match." : "That email and password don't match a staff account.", email };
  const home = await homeFor(data.user.id, data.user.email ?? email);
  if (!home) {
    await sb.auth.signOut({ scope: "local" }).catch(() => undefined);
    return { error: "This account has no staff or admin role. Students sign in on the student page.", email };
  }
  redirect(safeNext(form.get("next")) ?? home);
}

/** One-tap demo account (the shared demo password stays on the server). */
export async function signInPersona(key: PersonaKey) {
  const p = PERSONAS[key];
  if (!p) throw new Error("unknown persona");
  const sb = await userClient();
  await sb.auth.signOut({ scope: "local" }).catch(() => undefined);
  const { error } = await sb.auth.signInWithPassword({ email: p.email, password: process.env.DEMO_PERSONA_PASSWORD! });
  if (error) redirect(p.home.endsWith("/ask") ? "/signin/student?reason=failed" : "/signin?reason=failed");
  redirect(p.home);
}

export async function signOut() {
  const sb = await userClient();
  await sb.auth.signOut({ scope: "local" }).catch(() => undefined);
  redirect("/signin?reason=signed_out_done");
}

/** Students go back to the start page, where they can sign in again or carry on as a guest. */
export async function signOutStudent() {
  const sb = await userClient();
  await sb.auth.signOut({ scope: "local" }).catch(() => undefined);
  redirect("/");
}
