/**
 * End-of-service and bonus rules, each checked once against the law text:
 * - UAE: Federal Decree-Law 33/2021, Art. 51.
 * - Saudi Arabia: Labour Law Arts. 84–85.
 * - Mexico: Ley Federal del Trabajo, Art. 87.
 * - Indonesia: Permenaker 6/2016 (THR).
 */

import { RULES } from "@/data/rules";

const UAE = RULES["uae-gratuity"].data;
const KSA = RULES["ksa-end-of-service"].data;
const AGU = RULES["mx-aguinaldo"].data;
const THR = RULES["id-thr"].data;
const EGID = RULES["eg-national-id"].data;

export type Service = { y: number; m: number; d: number };

/** Service length in years, with months as twelfths and days as 1/365. */
export const serviceYears = (s: Service, unpaidDays = 0) =>
  Math.max(0, s.y + s.m / 12 + s.d / 365 - unpaidDays / 365);

/** UAE: 21 days' basic pay a year for the first five years, 30 after. */
export function uaeGratuity(basicMonthly: number, years: number) {
  if (years < UAE.minYears)
    return { eligible: false as const, days: 0, amount: 0 };
  const days =
    UAE.firstYearsDays * Math.min(years, UAE.firstYears) +
    UAE.laterDays * Math.max(years - UAE.firstYears, 0);
  const raw = (days * basicMonthly) / UAE.dayDivisor;
  const cap = UAE.capMonths * basicMonthly;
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
  const full =
    wage * KSA.firstYearsMonths * Math.min(years, KSA.firstYears) +
    wage * KSA.laterMonths * Math.max(years - KSA.firstYears, 0);
  const share =
    reason === "end"
      ? 1
      : KSA.resignShares.reduce(
          (s, b) => (years >= b.fromYears ? b.share[0] / b.share[1] : s),
          0,
        );
  return { full, share, amount: full * share };
}

/** Mexico: at least 15 days' pay, pro rata for part of the year. */
export const aguinaldo = (daily: number, days: number, worked: number) =>
  (daily * days * Math.min(worked, AGU.yearDays)) / AGU.yearDays;
export const AGUINALDO_MIN_DAYS = AGU.minDays;
export const MONTH_DAYS = AGU.monthDays;

/** Indonesia: one month's wage after 12 months, months/12 before that. */
export const thr = (wage: number, months: number) =>
  months < THR.minMonths
    ? 0
    : months >= THR.fullMonths
      ? wage
      : (wage * months) / THR.fullMonths;

/* ---------- Egyptian national ID ---------- */

export const EG_GOVS: Record<string, { ar: string; en: string }> = EGID.govs;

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
  const century = (EGID.centuries as Record<string, number>)[n[0]];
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
