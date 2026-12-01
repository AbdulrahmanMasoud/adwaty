/**
 * Every rule a tool depends on that can change over time (rates, sizes,
 * legal formulas), with when it was last checked and where.
 *
 * One JSON file per rule set, so an admin dashboard can later list, edit
 * and re-review them without touching code. Tools read `data` from here
 * and never hard-code these values.
 */
import egNationalId from "./eg-national-id.json";
import brSalary from "./br-salary.json";
import egSalary from "./eg-salary.json";
import esSalary from "./es-salary.json";
import hijriDates from "./hijri-dates.json";
import idSalary from "./id-salary.json";
import idThr from "./id-thr.json";
import inSalary from "./in-salary.json";
import ksaEndOfService from "./ksa-end-of-service.json";
import mxAguinaldo from "./mx-aguinaldo.json";
import mxSalary from "./mx-salary.json";
import passportPhotoSpecs from "./passport-photo-specs.json";
import prayerMethods from "./prayer-methods.json";
import saGosi from "./sa-gosi.json";
import uaeGratuity from "./uae-gratuity.json";
import ukSalary from "./uk-salary.json";
import vatRates from "./vat-rates.json";

export type RuleSource = { title: string; url: string };

export type RuleSet<T = unknown> = {
  id: string;
  /** tool ids whose output depends on this */
  tools: string[];
  /** ISO 3166 code when the rule belongs to one country */
  country?: string;
  title: { ar: string; en: string };
  /** YYYY-MM-DD: the day someone last checked every value against the sources */
  reviewedAt: string;
  /** how often to re-check */
  reviewEveryMonths: number;
  /** YYYY-MM-DD the values took effect, when the source says */
  effectiveFrom?: string;
  sources: RuleSource[];
  /** plain-language steps shown on the tool page under "how we calculate it" */
  method: { ar: string[]; en: string[] };
  /** for the reviewer: caveats, pending changes to watch */
  notes?: string;
  data: T;
};

export const RULES = {
  "vat-rates": vatRates,
  "uae-gratuity": uaeGratuity,
  "ksa-end-of-service": ksaEndOfService,
  "mx-aguinaldo": mxAguinaldo,
  "id-thr": idThr,
  "eg-national-id": egNationalId,
  "passport-photo-specs": passportPhotoSpecs,
  "prayer-methods": prayerMethods,
  "hijri-dates": hijriDates,
  "eg-salary": egSalary,
  "uk-salary": ukSalary,
  "in-salary": inSalary,
  "sa-gosi": saGosi,
  "br-salary": brSalary,
  "mx-salary": mxSalary,
  "id-salary": idSalary,
  "es-salary": esSalary,
} satisfies Record<string, RuleSet>;

export type RuleId = keyof typeof RULES;

/** The JSON files, i.e. the defaults before any dashboard edit. */
export const ALL_RULES: RuleSet[] = Object.values(RULES);

export const isRuleId = (id: string): id is RuleId => Object.hasOwn(RULES, id);

/*
 * The values tools actually use. They start as the files and are replaced by
 * the dashboard's edits on each tool page (applyRules), so code must read
 * through liveData()/currentRule() and never keep a copy of a value.
 */
const current: Record<string, RuleSet> = { ...RULES };

export function currentRule<K extends RuleId>(id: K): (typeof RULES)[K] {
  return current[id] as (typeof RULES)[K];
}

/** Replaces the rule sets in use (from the server's effective rules). */
export function applyRules(rules: Pick<RuleSet, "id" | "data">[]) {
  for (const r of rules)
    if (isRuleId(r.id)) current[r.id] = { ...RULES[r.id], ...r } as RuleSet;
}

/**
 * A stand-in for `currentRule(id).data` that always reads the version in
 * use, so a module can hold it in a constant at load time.
 */
export function liveData<K extends RuleId>(id: K): (typeof RULES)[K]["data"] {
  const now = () => current[id].data as object;
  const target = Array.isArray(RULES[id].data) ? [] : {};
  return new Proxy(target, {
    get: (_, p) => Reflect.get(now(), p),
    has: (_, p) => Reflect.has(now(), p),
    ownKeys: () => Reflect.ownKeys(now()),
    getOwnPropertyDescriptor: (_, p) => {
      const d = Reflect.getOwnPropertyDescriptor(now(), p);
      return d && { ...d, configurable: true };
    },
  }) as (typeof RULES)[K]["data"];
}

/** Rule sets a tool's page should credit. */
export const rulesFor = (toolId: string) =>
  ALL_RULES.filter((r) => r.tools.includes(toolId));

/** The date a rule is next due for review (YYYY-MM-DD). */
export function reviewDue(
  r: Pick<RuleSet, "reviewedAt" | "reviewEveryMonths">,
) {
  const [y, m, d] = r.reviewedAt.split("-").map(Number);
  const due = new Date(Date.UTC(y, m - 1 + r.reviewEveryMonths, d));
  return due.toISOString().slice(0, 10);
}
