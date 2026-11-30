import { connection } from "next/server";

/**
 * The visitor's own address, as Cloudflare sees it. Nothing is stored or
 * logged here; the page shows it back to the same visitor.
 */
export async function GET(request: Request) {
  await connection(); // per request, never cached
  const h = request.headers;
  const ip =
    h.get("cf-connecting-ip") ??
    h.get("x-real-ip") ??
    h.get("x-forwarded-for")?.split(",")[0]?.trim() ??
    null;
  const country = h.get("cf-ipcountry");
  return Response.json(
    {
      ip,
      // "XX" = unknown, "T1" = Tor
      country:
        country && /^[A-Z]{2}$/.test(country) && country !== "XX"
          ? country
          : null,
    },
    {
      headers: {
        "cache-control": "no-store, private",
        "x-robots-tag": "noindex",
      },
    },
  );
}
