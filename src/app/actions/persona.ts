"use server";
import { redirect } from "next/navigation";
import { userClient } from "@/server/platform/supabase";
import { PERSONAS, type PersonaKey } from "@/server/auth/session";

/** Sign in as a seeded demo persona (judges never see a sign-up form). */
export async function signInPersona(key: PersonaKey) {
  const p = PERSONAS[key];
  if (!p) throw new Error("unknown persona");
  const sb = await userClient();
  await sb.auth.signOut({ scope: "local" }).catch(() => undefined);
  const { error } = await sb.auth.signInWithPassword({ email: p.email, password: process.env.DEMO_PERSONA_PASSWORD! });
  if (error) redirect(`/?signin=failed`);
  redirect(p.home);
}

export async function signOut() {
  const sb = await userClient();
  await sb.auth.signOut({ scope: "local" }).catch(() => undefined);
  redirect("/");
}
