"use server";
import { redirect } from "next/navigation";
import { serviceClient, userClient } from "@/server/platform/supabase";
import { PERSONAS, type PersonaKey } from "@/server/auth/session";

export type SignInState = { error?: string; email?: string };

/** Where an account lands: admins go to the console, office staff to their inbox. */
async function homeFor(userId: string): Promise<string | null> {
  const { data } = await serviceClient().from("memberships").select("role, campuses(slug)").eq("user_id", userId);
  const rows = (data ?? []) as unknown as { role: string; campuses: { slug: string } | null }[];
  const admin = rows.find((r) => r.role === "campus_admin" || r.role === "ops_admin");
  if (admin?.campuses) return `/${admin.campuses.slug}/admin`;
  const staff = rows.find((r) => r.role === "staff" || r.role === "doc_owner");
  if (staff?.campuses) return `/${staff.campuses.slug}/staff`;
  return null;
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
  if (!email || !password) return { error: "Enter your email and password.", email };
  const sb = await userClient();
  await sb.auth.signOut({ scope: "local" }).catch(() => undefined);
  const { data, error } = await sb.auth.signInWithPassword({ email, password });
  if (error || !data.user) return { error: "That email and password don't match a staff account.", email };
  const home = await homeFor(data.user.id);
  if (!home) {
    await sb.auth.signOut({ scope: "local" }).catch(() => undefined);
    return { error: "This account has no staff or admin role. Students don't need to sign in.", email };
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
  if (error) redirect(`/signin?reason=failed`);
  redirect(p.home);
}

export async function signOut() {
  const sb = await userClient();
  await sb.auth.signOut({ scope: "local" }).catch(() => undefined);
  redirect("/signin?reason=signed_out_done");
}
