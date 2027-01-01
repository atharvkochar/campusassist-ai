import { createClient, type SupabaseClient } from "@supabase/supabase-js";

export const svc = () =>
  createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SERVICE_ROLE_KEY!, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

export const anonSb = () =>
  createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

export async function asPersona(email: string): Promise<SupabaseClient> {
  const c = anonSb();
  const { error } = await c.auth.signInWithPassword({ email, password: process.env.DEMO_PERSONA_PASSWORD! });
  if (error) throw error;
  return c;
}

export async function campusId(slug: string): Promise<string> {
  const { data, error } = await svc().from("campuses").select("id").eq("slug", slug).single();
  if (error) throw error;
  return data.id;
}

export async function seedDay(slug = "north"): Promise<string> {
  const { data } = await svc()
    .from("audit_log")
    .select("data")
    .eq("campus_id", await campusId(slug))
    .eq("action", "seed.reset")
    .order("chain_seq", { ascending: false })
    .limit(1)
    .single();
  return (data as { data: { T: string } }).data.T;
}
