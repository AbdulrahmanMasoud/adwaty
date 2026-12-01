import { NextResponse, type NextRequest } from "next/server";
import { isLocale } from "@/i18n/locales";
import { negotiateLocale } from "@/i18n/negotiate";
import { TOOLS } from "@/tools/registry";

/** First path segments that exist under /<locale>/ */
const KNOWN = new Set<string>([
  "tools",
  "ui",
  "page-not-found",
  ...TOOLS.map((t) => t.id),
]);

/**
 * - "/" (and any path without a locale) goes to the visitor's language once.
 *   Localised URLs are never redirected to another language.
 * - Unknown pages get a real 404 status. With Cache Components the page
 *   shell streams before notFound() runs, which would otherwise answer 200.
 */
export async function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;
  const [, first = "", second, ...rest] = pathname.split("/");

  if (!isLocale(first)) {
    const locale = negotiateLocale(request.headers.get("accept-language"));
    const url = request.nextUrl.clone();
    url.pathname = `/${locale}${pathname === "/" ? "" : pathname}`;
    const res = NextResponse.redirect(url, 307);
    res.headers.set("Vary", "Accept-Language");
    return res;
  }

  const unknown =
    (second !== undefined && second !== "" && !KNOWN.has(second)) ||
    rest.length > 0;
  if (unknown) {
    // A rewrite keeps a 200 status, so render the 404 page and resend it as a 404
    const page = await fetch(new URL(`/${first}/page-not-found`, request.url));
    return new NextResponse(page.body, {
      status: 404,
      headers: {
        "content-type": "text/html; charset=utf-8",
        "cache-control": "public, max-age=300",
      },
    });
  }

  return NextResponse.next();
}

export const config = {
  matcher: [
    // Everything except API routes, the admin dashboard, Next internals and files with an extension
    "/((?!api|admin|_next/static|_next/image|.*\\..*).*)",
  ],
};
