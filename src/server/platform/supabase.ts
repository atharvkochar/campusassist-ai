import "server-only";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";

const url = () => process.env.NEXT_PUBLIC_SUPABASE_URL!;
const anon = () => process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!;

let service: SupabaseClient | null = null;

/**
 * Service client: bypasses RLS. Only for server modules that own answers/cache/telemetry/audit/outbox/ingestion,
 * and every query through it MUST filter by campus_id explicitly.
 */
export function serviceClient(): SupabaseClient {
  if (!service) {
    service = createClient(url(), process.env.SUPABASE_SERVICE_ROLE_KEY!, {
      auth: { persistSession: false, autoRefreshToken: false },
    });
  }
  return service;
}

/** Caller-scoped client (RLS enforced with the user's JWT from cookies). For route handlers and server components. */
export async function userClient(): Promise<SupabaseClient> {
  const store = await cookies();
  return createServerClient(url(), anon(), {
    cookies: {
      getAll: () => store.getAll(),
      setAll: (list) => {
        try {
          list.forEach(({ name, value, options }) => store.set(name, value, options));
        } catch {
          // called from a server component: cookies are read-only there; proxy refreshes the session instead
        }
      },
    },
  });
}

/** Anonymous client without cookies (scripts/tests). */
export function anonClient(): SupabaseClient {
  return createClient(url(), anon(), { auth: { persistSession: false, autoRefreshToken: false } });
}
