import { redis } from "./redis";

export type BreakerState = "closed" | "open" | "half_open";

/**
 * Per-dependency circuit breaker. State lives in Redis (shared across instances) with the in-memory fallback.
 * closed → (failThreshold consecutive failures) → open for openMs → half_open (one trial) → closed|open.
 */
export function breaker(name: string, opts: { failThreshold?: number; openMs?: number } = {}) {
  const failThreshold = opts.failThreshold ?? 3;
  const openMs = opts.openMs ?? 30_000;
  const kFails = `brk:${name}:fails`;
  const kOpenUntil = `brk:${name}:open_until`;

  async function openUntil(): Promise<number> {
    return Number((await redis.get(kOpenUntil)) ?? "0");
  }

  return {
    name,
    async state(): Promise<BreakerState> {
      const until = await openUntil();
      if (until === 0) return "closed";
      return Date.now() < until ? "open" : "half_open";
    },
    async canPass(): Promise<boolean> {
      const until = await openUntil();
      return until === 0 || Date.now() >= until;
    },
    async success(): Promise<void> {
      await redis.del(kFails);
      await redis.del(kOpenUntil);
    },
    async failure(cooldownMs?: number): Promise<void> {
      const n = await redis.incr(kFails, 10 * 60_000);
      if (n >= failThreshold || cooldownMs) {
        await redis.set(kOpenUntil, String(Date.now() + (cooldownMs ?? openMs)), 10 * 60_000);
      }
    },
  };
}
