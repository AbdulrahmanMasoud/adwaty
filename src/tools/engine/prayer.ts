/**
 * Prayer times with each country's calculation convention (adhan, MIT).
 * Angles checked once: Egypt 19.5°/17.5° (Egyptian General Authority of
 * Survey, endorsed by Dar al-Ifta); Saudi Umm al-Qura 18.5° and Isha 90 min
 * after Maghrib (120 in Ramadan); Indonesia Kemenag 20°/18°; Morocco 19°.
 */
import {
  CalculationMethod,
  CalculationParameters,
  Coordinates,
  HighLatitudeRule,
  Madhab,
  PrayerTimes,
} from "adhan";

export const METHODS = [
  "egypt",
  "ummalqura",
  "dubai",
  "qatar",
  "kuwait",
  "mwl",
  "karachi",
  "isna",
  "moonsighting",
  "kemenag",
  "jakim",
  "morocco",
  "turkey",
  "tehran",
] as const;
export type Method = (typeof METHODS)[number];

function params(m: Method): CalculationParameters {
  switch (m) {
    case "egypt":
      return CalculationMethod.Egyptian();
    case "ummalqura":
      return CalculationMethod.UmmAlQura();
    case "dubai":
      return CalculationMethod.Dubai();
    case "qatar":
      return CalculationMethod.Qatar();
    case "kuwait":
      return CalculationMethod.Kuwait();
    case "mwl":
      return CalculationMethod.MuslimWorldLeague();
    case "karachi":
      return CalculationMethod.Karachi();
    case "isna":
      return CalculationMethod.NorthAmerica();
    case "moonsighting":
      return CalculationMethod.MoonsightingCommittee();
    case "kemenag":
    case "jakim":
      return CalculationMethod.Singapore(); // 20° / 18°
    case "morocco": {
      const p = CalculationMethod.Other();
      p.fajrAngle = 19;
      p.ishaAngle = 17;
      return p;
    }
    case "turkey":
      return CalculationMethod.Turkey();
    case "tehran":
      return CalculationMethod.Tehran();
  }
}

/** Fajr / Isha angles as shown to people, e.g. "19.5° / 17.5°". */
export function describe(m: Method) {
  const p = params(m);
  return { fajr: p.fajrAngle, isha: p.ishaAngle, interval: p.ishaInterval };
}

/** The convention most people in a time zone's country follow. */
export function defaultMethod(tz: string): Method {
  const map: Record<string, Method> = {
    "Africa/Cairo": "egypt",
    "Asia/Riyadh": "ummalqura",
    "Asia/Dubai": "dubai",
    "Asia/Qatar": "qatar",
    "Asia/Kuwait": "kuwait",
    "Asia/Jakarta": "kemenag",
    "Asia/Kuala_Lumpur": "jakim",
    "Asia/Singapore": "jakim",
    "Africa/Casablanca": "morocco",
    "Europe/Istanbul": "turkey",
    "Asia/Tehran": "tehran",
    "Asia/Karachi": "karachi",
    "Asia/Kolkata": "karachi",
    "Asia/Dhaka": "karachi",
    "America/New_York": "isna",
    "America/Chicago": "isna",
    "America/Los_Angeles": "isna",
    "America/Toronto": "isna",
    "Europe/London": "moonsighting",
  };
  return map[tz] ?? "mwl";
}

/** Hanafi Asr is the norm in South Asia and Turkey. */
export const defaultHanafi = (tz: string) =>
  ["Asia/Karachi", "Asia/Kolkata", "Asia/Dhaka", "Europe/Istanbul"].includes(
    tz,
  );

export const PRAYERS = [
  "fajr",
  "sunrise",
  "dhuhr",
  "asr",
  "maghrib",
  "isha",
] as const;
export type PrayerName = (typeof PRAYERS)[number];

const hijriMonth = new Intl.DateTimeFormat("en-u-ca-islamic-umalqura", {
  month: "numeric",
  timeZone: "UTC",
});

/** Times for one calendar day (y-m-d) at a place, as UTC instants. */
export function prayerDay(
  lat: number,
  lon: number,
  y: number,
  m: number,
  d: number,
  method: Method,
  hanafi: boolean,
): Record<PrayerName, Date> {
  const p = params(method);
  p.madhab = hanafi ? Madhab.Hanafi : Madhab.Shafi;
  const coords = new Coordinates(lat, lon);
  p.highLatitudeRule = HighLatitudeRule.recommended(coords);
  // Umm al-Qura: Isha is 120 minutes after Maghrib in Ramadan
  if (
    method === "ummalqura" &&
    hijriMonth.format(Date.UTC(y, m - 1, d)) === "9"
  )
    p.ishaInterval = 120;
  // adhan reads the date's local y/m/d parts
  const t = new PrayerTimes(coords, new Date(y, m - 1, d), p);
  return {
    fajr: t.fajr,
    sunrise: t.sunrise,
    dhuhr: t.dhuhr,
    asr: t.asr,
    maghrib: t.maghrib,
    isha: t.isha,
  };
}
