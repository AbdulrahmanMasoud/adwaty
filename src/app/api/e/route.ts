import { lt } from "drizzle-orm";
import { getDb, schema } from "@/lib/db";
import { clientIp, rateLimit } from "@/lib/rate-limit";
import { countryOf, deviceOf, isBot, visitorId } from "@/lib/analytics";
import { isLocale } from "@/i18n/locales";
import { TOOLS } from "@/tools/registry";

const TOOL_IDS = new Set(TOOLS.map((t) => t.id));
const KEEP_DAYS = 400;

/**
 * Cookieless page-view / tool-use beacon (src/components/analytics.tsx).
 * Always answers 204 so it never shows as an error in the visitor's console.
 */
export async function POST(request: Request) {
  const done = new Response(null, { status: 204 });
  const h = request.headers;
  const ua = h.get("user-agent") ?? "";
  if (isBot(ua) || !process.env.DATABASE_URL) return done;
  const ip = clientIp(h);
  const { ok } = await rateLimit(`e:${ip}`, 120, 60);
  if (!ok) return done;

  let body: { t?: unknown; p?: unknown; r?: unknown };
  try {
    body = JSON.parse(await request.text());
  } catch {
    return done;
  }
  const type = body.t === "use" ? "use" : body.t === "view" ? "view" : null;
  const path = typeof body.p === "string" ? body.p.split(/[?#]/)[0] : "";
  if (!type || !path.startsWith("/") || path.length > 200) return done;
  if (path.startsWith("/admin") || path.startsWith("/api")) return done;

  const [, first, second] = path.split("/");
  const locale = isLocale(first) ? first : null;
  const toolId = locale && second && TOOL_IDS.has(second) ? second : null;
  if (type === "use" && !toolId) return done;

  let referrer: string | null = null;
  if (typeof body.r === "string" && body.r) {
    try {
      const host = new URL(body.r).hostname.replace(/^www\./, "");
      const self = new URL(request.url).hostname.replace(/^www\./, "");
      if (host && host !== self) referrer = host.slice(0, 100);
    } catch {
      // not a URL: ignore
    }
  }

  try {
    const { db } = getDb();
    await db.insert(schema.events).values({
      type,
      path,
      toolId,
      locale,
      country: countryOf(h),
      device: deviceOf(ua),
      referrer,
      visitor: await visitorId(ip, ua),
    });
    // trim old rows now and then instead of a cron
    if (Math.random() < 0.001)
      await db
        .delete(schema.events)
        .where(lt(schema.events.ts, new Date(Date.now() - KEEP_DAYS * 864e5)));
  } catch (e) {
    console.error("[analytics]", e);
  }
  return done;
}
