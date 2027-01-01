import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { __resetRedis, redis, setRedisDown } from "@/server/platform/redis";
import { breaker } from "@/server/platform/breaker";

describe("redis fallback", () => {
  beforeEach(() => {
    __resetRedis();
    setRedisDown(true); // force in-memory path regardless of env
  });
  afterEach(() => __resetRedis());

  it("falls back to memory and SET NX works within TTL", async () => {
    expect(redis.mode()).toBe("memory");
    expect(await redis.setNxPx("lock:a", "1", 1000)).toBe(true);
    expect(await redis.setNxPx("lock:a", "1", 1000)).toBe(false);
  });

  it("breaker opens after 3 failures and blocks", async () => {
    const b = breaker("test-provider", { failThreshold: 3, openMs: 30_000 });
    expect(await b.canPass()).toBe(true);
    await b.failure();
    await b.failure();
    expect(await b.canPass()).toBe(true);
    await b.failure();
    expect(await b.canPass()).toBe(false);
    expect(await b.state()).toBe("open");
    await b.success();
    expect(await b.state()).toBe("closed");
  });
});
