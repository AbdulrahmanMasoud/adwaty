/**
 * End-of-service and bonus rules, each checked once against the law text:
 * - UAE: Federal Decree-Law 33/2021, Art. 51.
 * - Saudi Arabia: Labour Law Arts. 84–85.
 * - Mexico: Ley Federal del Trabajo, Art. 87.
 * - Indonesia: Permenaker 6/2016 (THR).
 */

export type Service = { y: number; m: number; d: number };

/** Service length in years, with months as twelfths and days as 1/365. */
export const serviceYears = (s: Service, unpaidDays = 0) =>
  Math.max(0, s.y + s.m / 12 + s.d / 365 - unpaidDays / 365);

/** UAE: 21 days' basic pay a year for the first five years, 30 after. */
export function uaeGratuity(basicMonthly: number, years: number) {
  if (years < 1) return { eligible: false as const, days: 0, amount: 0 };
  const days = 21 * Math.min(years, 5) + 30 * Math.max(years - 5, 0);
  const raw = (days * basicMonthly) / 30;
  const cap = 24 * basicMonthly;
  return {
    eligible: true as const,
    days,
    amount: Math.min(raw, cap),
    capped: raw > cap,
  };
}

/** Saudi Arabia: half a month a year for five years, a full month after. */
export function saudiEos(
  wage: number,
  years: number,
  reason: "end" | "resign",
) {
  const full = (wage / 2) * Math.min(years, 5) + wage * Math.max(years - 5, 0);
  const share =
    reason === "end"
      ? 1
      : years < 2
        ? 0
        : years < 5
          ? 1 / 3
          : years < 10
            ? 2 / 3
            : 1;
  return { full, share, amount: full * share };
}

/** Mexico: at least 15 days' pay, pro rata for part of the year. */
export const aguinaldo = (daily: number, days: number, worked: number) =>
  (daily * days * Math.min(worked, 365)) / 365;

/** Indonesia: one month's wage after 12 months, months/12 before that. */
export const thr = (wage: number, months: number) =>
  months < 1 ? 0 : months >= 12 ? wage : (wage * months) / 12;

/* ---------- Egyptian national ID ---------- */

export const EG_GOVS: Record<string, { ar: string; en: string }> = {
  "01": { ar: "القاهرة", en: "Cairo" },
  "02": { ar: "الإسكندرية", en: "Alexandria" },
  "03": { ar: "بورسعيد", en: "Port Said" },
  "04": { ar: "السويس", en: "Suez" },
  "11": { ar: "دمياط", en: "Damietta" },
  "12": { ar: "الدقهلية", en: "Dakahlia" },
  "13": { ar: "الشرقية", en: "Sharqia" },
  "14": { ar: "القليوبية", en: "Qalyubia" },
  "15": { ar: "كفر الشيخ", en: "Kafr El Sheikh" },
  "16": { ar: "الغربية", en: "Gharbia" },
  "17": { ar: "المنوفية", en: "Monufia" },
  "18": { ar: "البحيرة", en: "Beheira" },
  "19": { ar: "الإسماعيلية", en: "Ismailia" },
  "21": { ar: "الجيزة", en: "Giza" },
  "22": { ar: "بني سويف", en: "Beni Suef" },
  "23": { ar: "الفيوم", en: "Faiyum" },
  "24": { ar: "المنيا", en: "Minya" },
  "25": { ar: "أسيوط", en: "Asyut" },
  "26": { ar: "سوهاج", en: "Sohag" },
  "27": { ar: "قنا", en: "Qena" },
  "28": { ar: "أسوان", en: "Aswan" },
  "29": { ar: "الأقصر", en: "Luxor" },
  "31": { ar: "البحر الأحمر", en: "Red Sea" },
  "32": { ar: "الوادي الجديد", en: "New Valley" },
  "33": { ar: "مطروح", en: "Matrouh" },
  "34": { ar: "شمال سيناء", en: "North Sinai" },
  "35": { ar: "جنوب سيناء", en: "South Sinai" },
  "88": { ar: "مواليد خارج مصر", en: "Born outside Egypt" },
};

export type EgIdResult =
  | {
      ok: true;
      birth: { y: number; m: number; d: number };
      gov: string;
      male: boolean;
    }
  | { ok: false; reason: "length" | "century" | "date" | "future" | "gov" };

const toAscii = (s: string) =>
  s
    .replace(/[٠-٩]/g, (c) => String(c.charCodeAt(0) - 0x660))
    .replace(/[۰-۹]/g, (c) => String(c.charCodeAt(0) - 0x6f0))
    .replace(/\D/g, "");

/** Reads the fields encoded in a 14-digit Egyptian national ID. */
export function readEgyptId(input: string, today?: string): EgIdResult {
  const n = toAscii(input);
  if (n.length !== 14) return { ok: false, reason: "length" };
  const century = { "2": 1900, "3": 2000 }[n[0]];
  if (!century) return { ok: false, reason: "century" };
  const y = century + Number(n.slice(1, 3));
  const m = Number(n.slice(3, 5));
  const d = Number(n.slice(5, 7));
  const dt = new Date(Date.UTC(y, m - 1, d));
  if (
    m < 1 ||
    m > 12 ||
    dt.getUTCFullYear() !== y ||
    dt.getUTCMonth() !== m - 1 ||
    dt.getUTCDate() !== d
  )
    return { ok: false, reason: "date" };
  const iso = `${y}-${n.slice(3, 5)}-${n.slice(5, 7)}`;
  if (today && iso > today) return { ok: false, reason: "future" };
  const gov = n.slice(7, 9);
  if (!EG_GOVS[gov]) return { ok: false, reason: "gov" };
  return { ok: true, birth: { y, m, d }, gov, male: Number(n[12]) % 2 === 1 };
}
