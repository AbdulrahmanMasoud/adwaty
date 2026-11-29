import type { Locale } from "./locales";

const NUMBER_LOCALE: Record<Locale, string> = { ar: "ar-EG", en: "en-US" };

/** Numbers in the locale's own digits (Arabic-Indic for ar). */
export function formatNumber(
  locale: Locale,
  n: number,
  opts?: Intl.NumberFormatOptions,
) {
  return new Intl.NumberFormat(NUMBER_LOCALE[locale], opts).format(n);
}

/** Up to `digits` decimals, no trailing zeros. */
export const formatDecimal = (locale: Locale, n: number, digits = 2) =>
  formatNumber(locale, n, { maximumFractionDigits: digits });

/** Intl locale tag used for numbers and dates. */
export const intlLocale = (locale: Locale) => NUMBER_LOCALE[locale];

/** Replaces `{name}` placeholders. Safe in Server and Client Components. */
export function fill(template: string, vars: Record<string, string | number>) {
  return template.replace(/\{(\w+)\}/g, (_, k) => String(vars[k] ?? `{${k}}`));
}
