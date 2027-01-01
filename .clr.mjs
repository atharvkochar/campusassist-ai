import { createClient } from "@supabase/supabase-js";
const sb = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY, { auth: { persistSession: false } });
const { error, count } = await sb.from("answer_cache").delete({ count: "exact" }).neq("cache_key", "");
console.log("cleared", count, error?.message ?? "");
