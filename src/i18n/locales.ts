/**
 * The single source of truth for supported languages.
 * Adding a language = add it here + add `dictionaries/<code>.json`.
 */
export const LOCALES = [
  { code: "ar", name: "العربية", dir: "rtl" },
  { code: "en", name: "English", dir: "ltr" },
] as const;

export type Locale = (typeof LOCALES)[number]["code"];

export const LOCALE_CODES: readonly Locale[] = LOCALES.map((l) => l.code);

/**
 * Fallback for visitors whose language we don't support yet.
 * Also used as the `x-default` hreflang target.
 */
export const DEFAULT_LOCALE: Locale = "en";

export function isLocale(value: string): value is Locale {
  return (LOCALE_CODES as readonly string[]).includes(value);
}

export function localeInfo(locale: Locale) {
  return LOCALES.find((l) => l.code === locale)!;
}

export function dirOf(locale: Locale): "rtl" | "ltr" {
  return localeInfo(locale).dir;
}
