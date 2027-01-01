import { z } from "zod";

const schema = z.object({
  NEXT_PUBLIC_SUPABASE_URL: z.string().url(),
  NEXT_PUBLIC_SUPABASE_ANON_KEY: z.string().min(10),
  SUPABASE_SERVICE_ROLE_KEY: z.string().min(10),
  UPSTASH_REDIS_REST_URL: z.string().url().optional().or(z.literal("")),
  UPSTASH_REDIS_REST_TOKEN: z.string().optional(),
  GEMINI_API_KEY: z.string().optional(),
  GROQ_API_KEY: z.string().optional(),
  LLM_ORDER: z.string().default("groq-a,groq-b,gemini"),
  GEMINI_MODEL: z.string().default("gemini-flash-lite-latest"),
  GROQ_MODEL_A: z.string().default("openai/gpt-oss-120b"),
  GROQ_MODEL_B: z.string().default("openai/gpt-oss-20b"),
  EVAL_MODE: z.string().optional(),
  DEMO_MODE: z.string().default("1"),
  DEMO_PERSONA_PASSWORD: z.string().default("kestrel-demo-2027"),
  DRAIN_SECRET: z.string().default("dev-drain-secret"),
  APP_URL: z.string().default("http://localhost:3000"),
});

export type Env = z.infer<typeof schema>;

let cached: Env | null = null;

/** Server-only environment, validated once. Throws with a readable message if something required is missing. */
export function env(): Env {
  if (cached) return cached;
  const parsed = schema.safeParse(process.env);
  if (!parsed.success) {
    const missing = parsed.error.issues.map((i) => i.path.join(".")).join(", ");
    throw new Error(`Environment misconfigured: ${missing}`);
  }
  cached = parsed.data;
  return cached;
}

export const isEvalMode = () => process.env.EVAL_MODE === "1";

/** test-only: reset the memoised env */
export function __resetEnv() {
  cached = null;
}
