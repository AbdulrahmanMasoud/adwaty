import "server-only";
import { randomBytes } from "node:crypto";
import { getRedis } from "./redis";
import { sha256 } from "./admin/crypto";

const BOT =
  /bot|crawl|spider|slurp|facebookexternalhit|embedly|preview|headless|lighthouse|pingdom|uptime|python|curl|wget|go-http|axios|node-fetch|okhttp|java\//i;

export const isBot = (ua: string) => !ua || BOT.test(ua);

export function deviceOf(ua: string): "mobile" | "tablet" | "desktop" {
  if (/iPad|Tablet|PlayBook|Silk|Android(?!.*Mobi)/i.test(ua)) return "tablet";
  if (/Mobi|iPhone|iPod|Android|IEMobile|Opera Mini/i.test(ua)) return "mobile";
  return "desktop";
}

const g = globalThis as unknown as { __salt?: { day: string; salt: string } };

/**
 * A random salt per UTC day, shared by all app instances through Redis (one
 * per process without it). Yesterday's salt is gone, so hashes can't be
 * linked across days.
 */
async function dailySalt(day: string) {
  const redis = getRedis();
  if (redis) {
    const key = `analytics:salt:${day}`;
    try {
      await redis.set(
        key,
        randomBytes(16).toString("hex"),
        "EX",
        2 * 86400,
        "NX",
      );
      const s = await redis.get(key);
      if (s) return s;
    } catch {
      // fall through to the process salt
    }
  }
  if (g.__salt?.day !== day)
    g.__salt = { day, salt: randomBytes(16).toString("hex") };
  return g.__salt.salt;
}

/** Same person + browser on the same day → same value; nothing else. */
export async function visitorId(ip: string, ua: string, now = new Date()) {
  const day = now.toISOString().slice(0, 10);
  return sha256(`${await dailySalt(day)}|${ip}|${ua}`).slice(0, 22);
}

/** Cloudflare's country header, when it's a real country. */
export function countryOf(h: Headers) {
  const c = h.get("cf-ipcountry")?.toUpperCase();
  return c && /^[A-Z]{2}$/.test(c) && c !== "XX" && c !== "T1" ? c : null;
}
