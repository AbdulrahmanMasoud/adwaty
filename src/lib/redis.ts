import "server-only";
import Redis from "ioredis";

const g = globalThis as unknown as { __redis?: Redis | null };

/** Shared client, or null when REDIS_URL isn't set (local dev without Redis). */
export function getRedis(): Redis | null {
  if (g.__redis !== undefined) return g.__redis;
  const url = process.env.REDIS_URL;
  g.__redis = url
    ? new Redis(url, {
        maxRetriesPerRequest: 1,
        // queue commands while (re)connecting, but never hang a request on it
        commandTimeout: 500,
      })
    : null;
  g.__redis?.on("error", (e) => console.error("[redis]", e.message));
  return g.__redis;
}
