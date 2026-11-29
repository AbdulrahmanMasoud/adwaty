import type { MetadataRoute } from "next";
import { LOCALE_CODES } from "@/i18n/locales";
import { languageAlternates, pageUrl } from "@/lib/site";
import { TOOLS } from "@/tools/registry";

/**
 * One entry per page per language, each listing every language version
 * (hreflang in the sitemap rather than in <head>, so it scales to many
 * languages). Generated from the registry, so return links are always complete.
 */
export default function sitemap(): MetadataRoute.Sitemap {
  const paths: { path: string; priority: number }[] = [
    { path: "", priority: 1 },
    { path: "tools", priority: 0.8 },
    // "soon" pages are noindex until the tool ships, so they stay out of the sitemap
    ...TOOLS.filter((t) => t.status === "live").map((t) => ({
      path: t.id,
      priority: 0.9,
    })),
  ];

  return paths.flatMap(({ path, priority }) =>
    LOCALE_CODES.map((locale) => ({
      url: pageUrl(locale, path),
      priority,
      alternates: { languages: languageAlternates(path) },
    })),
  );
}
