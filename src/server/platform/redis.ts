import { Redis } from "@upstash/redis";

/**
 * Redis with a hard 300 ms budget per call and an in-memory fallback.
 * Redis is never the system of record: losing it degrades rate limits/locks to per-instance, nothing else.
 */
type Entry = { v: string; exp: number | null };
const mem = new Map<string, Entry>();
let client: Redis | null | undefined;
let forcedDown = false;

function upstash(): Redis | null {
  if (client !== undefined) return client;
  const url = process.env.UPSTASH_REDIS_REST_URL;
  const token = process.env.UPSTASH_REDIS_REST_TOKEN;
  client = url && token ? new Redis({ url, token, automaticDeserialization: false }) : null;
  return client;
}

export function mode(): "upstash" | "memory" {
  return upstash() && !forcedDown ? "upstash" : "memory";
}

/** chaos / tests: simulate Redis outage for this instance */
export function setRedisDown(down: boolean) {
  forcedDown = down;
}

async function withTimeout<T>(p: Promise<T>, ms = 300): Promise<T> {
  let t: ReturnType<typeof setTimeout>;
  const timeout = new Promise<never>((_, rej) => {
    t = setTimeout(() => rej(new Error("redis timeout")), ms);
  });
  try {
    return await Promise.race([p, timeout]);
  } finally {
    clearTimeout(t!);
  }
}

function memGet(key: string): string | null {
  const e = mem.get(key);
  if (!e) return null;
  if (e.exp !== null && e.exp < Date.now()) {
    mem.delete(key);
    return null;
  }
  return e.v;
}

async function attempt<T>(fn: (r: Redis) => Promise<T>, fallback: () => T): Promise<T> {
  const r = forcedDown ? null : upstash();
  if (!r) return fallback();
  try {
    return await withTimeout(fn(r));
  } catch {
    return fallback();
  }
}

export const redis = {
  mode,
  async get(key: string): Promise<string | null> {
    return attempt((r) => r.get<string>(key), () => memGet(key));
  },
  async set(key: string, value: string, ttlMs?: number): Promise<void> {
    await attempt(
      async (r) => {
        if (ttlMs) await r.set(key, value, { px: ttlMs });
        else await r.set(key, value);
      },
      () => {
        mem.set(key, { v: value, exp: ttlMs ? Date.now() + ttlMs : null });
      },
    );
  },
  /** SET NX PX: true if the lock/key was acquired */
  async setNxPx(key: string, value: string, ttlMs: number): Promise<boolean> {
    return attempt(
      async (r) => (await r.set(key, value, { nx: true, px: ttlMs })) === "OK",
      () => {
        if (memGet(key) !== null) return false;
        mem.set(key, { v: value, exp: Date.now() + ttlMs });
        return true;
      },
    );
  },
  async incr(key: string, ttlMs: number): Promise<number> {
    return attempt(
      async (r) => {
        const n = await r.incr(key);
        if (n === 1) await r.pexpire(key, ttlMs);
        return n;
      },
      () => {
        const cur = Number(memGet(key) ?? "0") + 1;
        const e = mem.get(key);
        mem.set(key, { v: String(cur), exp: e?.exp ?? Date.now() + ttlMs });
        return cur;
      },
    );
  },
  async del(key: string): Promise<void> {
    await attempt(
      async (r) => {
        await r.del(key);
      },
      () => {
        mem.delete(key);
      },
    );
  },
};

/** test helper */
export function __resetRedis() {
  mem.clear();
  client = undefined;
  forcedDown = false;
}
