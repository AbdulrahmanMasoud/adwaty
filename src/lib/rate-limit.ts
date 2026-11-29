import "server-only";
import { getRedis } from "./redis";

const memory = new Map<string, { n: number; reset: number }>();

/**
 * Fixed-window limiter. Uses Redis when available (shared across instances),
 * otherwise a per-process map, so dev works without Redis.
 * If Redis is configured but down, it fails open: availability over strictness.
 */
export async function rateLimit(key: string, limit: number, windowSec: number) {
  const redis = getRedis();
  if (redis) {
    try {
      const k = `rl:${key}:${Math.floor(Date.now() / 1000 / windowSec)}`;
      const [[, n]] = (await redis
        .multi()
        .incr(k)
        .expire(k, windowSec)
        .exec()) as [[null, number]];
      return { ok: n <= limit, remaining: Math.max(0, limit - n) };
    } catch {
      return { ok: true, remaining: limit };
    }
  }
  const now = Date.now();
  const e = memory.get(key);
  if (!e || e.reset < now) {
    memory.set(key, { n: 1, reset: now + windowSec * 1000 });
    return { ok: true, remaining: limit - 1 };
  }
  e.n++;
  return { ok: e.n <= limit, remaining: Math.max(0, limit - e.n) };
}

/** Visitor IP behind Cloudflare, falling back to the proxy chain. */
export function clientIp(headers: Headers) {
  return (
    headers.get("cf-connecting-ip") ??
    headers.get("x-forwarded-for")?.split(",")[0]?.trim() ??
    "unknown"
  );
}
