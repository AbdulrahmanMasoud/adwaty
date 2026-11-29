import { getDb, schema } from "@/lib/db";
import { clientIp, rateLimit } from "@/lib/rate-limit";
import { isLocale } from "@/i18n/locales";
import { getTool } from "@/tools";

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

/** POST { email, toolId, locale, website? } → 204. `website` is a honeypot. */
export async function POST(request: Request) {
  const { ok } = await rateLimit(`notify:${clientIp(request.headers)}`, 5, 600);
  if (!ok) return Response.json({ error: "rate_limited" }, { status: 429 });

  let body: Record<string, unknown>;
  try {
    body = await request.json();
  } catch {
    return Response.json({ error: "bad_json" }, { status: 400 });
  }

  // bots fill every field; pretend it worked
  if (typeof body.website === "string" && body.website)
    return new Response(null, { status: 204 });

  const email =
    typeof body.email === "string" ? body.email.trim().toLowerCase() : "";
  const toolId = typeof body.toolId === "string" ? body.toolId : "";
  const locale = typeof body.locale === "string" ? body.locale : "";
  const tool = getTool(toolId);

  if (!EMAIL.test(email) || email.length > 254)
    return Response.json({ error: "bad_email" }, { status: 400 });
  if (!tool || tool.status !== "soon")
    return Response.json({ error: "bad_tool" }, { status: 400 });
  if (!isLocale(locale))
    return Response.json({ error: "bad_locale" }, { status: 400 });

  try {
    await getDb()
      .db.insert(schema.notifySignups)
      .values({ email, toolId, locale })
      .onConflictDoNothing();
  } catch (e) {
    console.error("[notify]", e);
    return Response.json({ error: "unavailable" }, { status: 503 });
  }
  // same answer whether new or already signed up: doesn't reveal who's on the list
  return new Response(null, { status: 204 });
}
