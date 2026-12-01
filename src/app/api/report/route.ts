import { getDb, schema } from "@/lib/db";
import { clientIp, rateLimit } from "@/lib/rate-limit";
import { effectiveRulesFor } from "@/lib/rules-store";
import { isLocale } from "@/i18n/locales";
import { getTool } from "@/tools";

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const str = (v: unknown, max: number) =>
  typeof v === "string" ? v.trim().slice(0, max) : "";

/**
 * POST { toolId, locale, message, email?, inputs, results, website? } → 204.
 * "This calculation looks wrong." `website` is a honeypot. The rule versions
 * are taken from the server's registry, not from the client.
 */
export async function POST(request: Request) {
  const { ok } = await rateLimit(`report:${clientIp(request.headers)}`, 5, 600);
  if (!ok) return Response.json({ error: "rate_limited" }, { status: 429 });

  let body: Record<string, unknown>;
  try {
    body = await request.json();
  } catch {
    return Response.json({ error: "bad_json" }, { status: 400 });
  }
  if (typeof body.website === "string" && body.website)
    return new Response(null, { status: 204 });

  const toolId = str(body.toolId, 80);
  const locale = str(body.locale, 10);
  const message = str(body.message, 2000);
  const emailRaw = str(body.email, 254).toLowerCase();
  const tool = getTool(toolId);
  const rules = await effectiveRulesFor(toolId);

  if (!tool || tool.status !== "live" || rules.length === 0)
    return Response.json({ error: "bad_tool" }, { status: 400 });
  if (!isLocale(locale))
    return Response.json({ error: "bad_locale" }, { status: 400 });
  if (message.length < 3)
    return Response.json({ error: "bad_message" }, { status: 400 });
  if (emailRaw && !EMAIL.test(emailRaw))
    return Response.json({ error: "bad_email" }, { status: 400 });

  const inputs = (Array.isArray(body.inputs) ? body.inputs : [])
    .slice(0, 40)
    .map((f) => {
      const o = (f ?? {}) as Record<string, unknown>;
      return { label: str(o.label, 200), value: str(o.value, 500) };
    })
    .filter((f) => f.label || f.value);

  try {
    await getDb()
      .db.insert(schema.calcReports)
      .values({
        toolId,
        locale,
        message,
        email: emailRaw || null,
        inputs,
        results: str(body.results, 4000),
        rules: rules.map((r) => ({
          id: r.id,
          reviewedAt: r.reviewedAt,
          edited: r.edited,
        })),
      });
  } catch (e) {
    console.error("[report]", e);
    return Response.json({ error: "unavailable" }, { status: 503 });
  }
  return new Response(null, { status: 204 });
}
