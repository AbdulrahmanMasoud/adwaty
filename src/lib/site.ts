import { DEFAULT_LOCALE, LOCALE_CODES, type Locale } from "@/i18n/locales";

/** Absolute site origin, without a trailing slash. Set NEXT_PUBLIC_SITE_URL in production. */
export const SITE_URL = (
  process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3000"
).replace(/\/$/, "");

/** Absolute URL of a page in a given language. `path` has no locale and no leading slash: "", "tools", "merge-pdf". */
export function pageUrl(locale: Locale, path = "") {
  return `${SITE_URL}/${locale}${path ? `/${path}` : ""}`;
}

/** hreflang map for a page: every language plus x-default (the English version). */
export function languageAlternates(path = "") {
  return {
    ...Object.fromEntries(LOCALE_CODES.map((l) => [l, pageUrl(l, path)])),
    "x-default": pageUrl(DEFAULT_LOCALE, path),
  };
}

/** Per-page metadata shared by every route: self-referencing canonical and Open Graph basics. */
export function pageMeta(
  locale: Locale,
  path: string,
  title: string,
  description: string,
) {
  const url = pageUrl(locale, path);
  return {
    alternates: { canonical: url },
    openGraph: {
      type: "website" as const,
      url,
      title,
      description,
      locale: locale === "ar" ? "ar_EG" : "en_US",
      alternateLocale: LOCALE_CODES.filter((l) => l !== locale).map((l) =>
        l === "ar" ? "ar_EG" : "en_US",
      ),
    },
    twitter: { card: "summary_large_image" as const, title, description },
  };
}
