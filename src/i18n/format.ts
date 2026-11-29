import type { Locale } from "./locales";

const NUMBER_LOCALE: Record<Locale, string> = { ar: "ar-EG", en: "en-US" };

/** Numbers in the locale's own digits (Arabic-Indic for ar). */
export function formatNumber(locale: Locale, n: number) {
  return new Intl.NumberFormat(NUMBER_LOCALE[locale]).format(n);
}

/** Replaces `{name}` placeholders. Safe in Server and Client Components. */
export function fill(template: string, vars: Record<string, string | number>) {
  return template.replace(/\{(\w+)\}/g, (_, k) => String(vars[k] ?? `{${k}}`));
}
