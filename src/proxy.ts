import { NextResponse, type NextRequest } from "next/server";
import { isLocale } from "@/i18n/locales";
import { negotiateLocale } from "@/i18n/negotiate";

/**
 * Every page lives under /<locale>/. A request without a locale prefix
 * (only "/" in practice) is sent to the visitor's language once.
 * Localised URLs are never redirected to another language: search
 * engines must be able to reach every version.
 */
export function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;
  const first = pathname.split("/")[1] ?? "";

  if (isLocale(first)) return NextResponse.next();

  const locale = negotiateLocale(request.headers.get("accept-language"));
  const url = request.nextUrl.clone();
  url.pathname = `/${locale}${pathname === "/" ? "" : pathname}`;
  const res = NextResponse.redirect(url, 307);
  res.headers.set("Vary", "Accept-Language");
  return res;
}

export const config = {
  matcher: [
    // Everything except API routes, Next internals and files with an extension
    "/((?!api|_next/static|_next/image|.*\\..*).*)",
  ],
};
