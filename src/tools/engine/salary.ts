/**
 * Salary maths shared by the country calculators. Rates, limits and
 * brackets come from src/data/rules, never from here.
 */
import { RULES } from "@/data/rules";

/** [upper limit or null for "and above", marginal rate] */
export type Bracket = [number | null, number];

/** Tax on `income` with marginal brackets starting at 0. */
export function progressive(income: number, brackets: Bracket[]) {
  let tax = 0;
  let lower = 0;
  for (const [upper, rate] of brackets) {
    if (income <= lower) break;
    const top = upper === null ? income : Math.min(income, upper);
    tax += (top - lower) * rate;
    if (upper === null) break;
    lower = upper;
  }
  return tax;
}

const EG = RULES["eg-salary"].data;

/** Egypt: monthly payroll from a gross monthly salary. */
export function egyptSalary(gross: number, insuredWage: number | null) {
  const si = EG.socialInsurance;
  const insured =
    insuredWage === null
      ? 0
      : Math.min(si.maxWage, Math.max(si.minWage, insuredWage));
  const insurance = insured * si.employeeRate;
  const taxableYear = Math.max(
    0,
    (gross - insurance) * 12 - EG.personalExemptionYear,
  );
  // the whole income moves to a different table once it passes each threshold
  const table =
    EG.taxTables.find(
      (t) => t.incomeUpTo === null || taxableYear <= t.incomeUpTo,
    ) ?? EG.taxTables[EG.taxTables.length - 1];
  const taxYear = progressive(taxableYear, table.brackets as Bracket[]);
  const tax = taxYear / 12;
  const martyrs = gross * EG.martyrsFundRate;
  return {
    insured,
    insurance,
    taxableYear,
    tax,
    martyrs,
    net: gross - insurance - tax - martyrs,
    effectiveRate: gross > 0 ? tax / gross : 0,
  };
}

export const EG_SI = EG.socialInsurance;

/* ---------- United Kingdom (England, Wales, NI) ---------- */

const UK = RULES["uk-salary"].data;

/** Yearly income tax and employee NI on a yearly salary. */
export function ukSalary(gross: number) {
  // the allowance shrinks by £1 for every £2 over the taper point
  const allowance = Math.max(
    0,
    UK.personalAllowance - Math.max(0, gross - UK.allowanceTaperFrom) / 2,
  );
  const taxable = Math.max(0, gross - allowance);
  // the 45% band starts at £125,140, where the allowance has run out, so the
  // bands work on taxable income as published
  const tax = progressive(taxable, UK.bands as Bracket[]);
  const ni = UK.ni;
  const nic =
    Math.max(0, Math.min(gross, ni.upperEarningsLimit) - ni.primaryThreshold) *
      ni.mainRate +
    Math.max(0, gross - ni.upperEarningsLimit) * ni.upperRate;
  return { allowance, taxable, tax, ni: nic, net: gross - tax - nic };
}

/* ---------- India (new regime) ---------- */

const IN = RULES["in-salary"].data;

export function indiaSalary(gross: number) {
  const taxable = Math.max(0, gross - IN.standardDeduction);
  const slab = progressive(taxable, IN.slabs as Bracket[]);
  let rebate = 0;
  if (taxable <= IN.rebateIncomeLimit) rebate = Math.min(slab, IN.rebateMax);
  // marginal relief: just above the limit, tax can't exceed the excess income
  else rebate = Math.max(0, slab - (taxable - IN.rebateIncomeLimit));
  const afterRebate = slab - rebate;
  const cess = afterRebate * IN.cess;
  const tax = afterRebate + cess;
  return {
    taxable,
    slab,
    rebate,
    cess,
    tax,
    net: gross - tax,
    surchargeMissing: taxable > IN.surchargeFrom,
  };
}

/* ---------- Saudi Arabia (GOSI) ---------- */

const SA = RULES["sa-gosi"].data;

/** Employee's GOSI share. Saudi Arabia has no salary income tax. */
export function saudiSalary(
  basic: number,
  housing: number,
  other: number,
  kind: "legacy" | "new" | "expat",
  today: string,
) {
  const wage = Math.min(SA.maxWage, basic + housing);
  const pension =
    kind === "expat"
      ? SA.expatEmployee
      : kind === "legacy"
        ? SA.legacyPension
        : SA.newPensionSchedule.reduce(
            (r, s) => (today >= s.from ? s.rate : r),
            SA.newPensionSchedule[0].rate,
          );
  const saned = kind === "expat" ? 0 : SA.saned;
  const gosi = wage * (pension + saned);
  const gross = basic + housing + other;
  return { wage, pension, saned, gosi, gross, net: gross - gosi };
}

/* ---------- Brazil (CLT) ---------- */

const BR = RULES["br-salary"].data;

export function brazilInss(gross: number) {
  let lower = 0;
  let total = 0;
  for (const [upper, rate] of BR.inss as [number, number][]) {
    if (gross <= lower) break;
    total += (Math.min(gross, upper) - lower) * rate;
    lower = upper;
  }
  return total;
}

const irrfTable = (base: number) => {
  const row =
    BR.irrf.find((r) => r.upTo === null || base <= r.upTo) ??
    BR.irrf[BR.irrf.length - 1];
  return Math.max(0, base * row.rate - row.deduct);
};

export function brazilSalary(gross: number, dependents: number) {
  const inss = brazilInss(gross);
  // the payer uses whichever gives less tax: legal deductions or the flat discount
  const legal = Math.max(0, gross - inss - dependents * BR.dependent);
  const simple = Math.max(0, gross - BR.simplified);
  const useSimple = irrfTable(simple) < irrfTable(legal);
  const base = useSimple ? simple : legal;
  const table = irrfTable(base);
  const rd = BR.reduction;
  const reduction =
    gross <= rd.exemptUpTo
      ? table
      : gross <= rd.phaseOutUpTo
        ? Math.min(table, Math.max(0, rd.a - rd.b * gross))
        : 0;
  const irrf = table - reduction;
  return {
    inss,
    base,
    useSimple,
    table,
    reduction,
    irrf,
    net: gross - inss - irrf,
  };
}

/* ---------- Mexico ---------- */

const MX = RULES["mx-salary"].data;

export function mexicoSalary(gross: number) {
  const row =
    [...MX.isr].reverse().find(([lower]) => gross >= lower) ?? MX.isr[0];
  const isr = row[1] + (gross - row[0]) * row[2];
  const subsidy =
    gross <= MX.subsidy.incomeLimit ? MX.umaMonthly * MX.subsidy.umaShare : 0;
  const isrNet = Math.max(0, isr - subsidy);
  // SBC approximated by the monthly salary, capped at 25 UMA a day
  const im = MX.imss;
  const sbc = Math.min(gross, im.sbcCapUma * MX.umaDaily * MX.monthDays);
  const excess = Math.max(
    0,
    sbc - im.excessOverUma * MX.umaDaily * MX.monthDays,
  );
  const r = im.rates;
  const imss =
    excess * im.excessRate +
    sbc * (r.cashBenefits + r.pensionersMedical + r.disabilityLife + r.oldAge);
  return { isr, subsidy, isrNet, imss, net: gross - isrNet - imss };
}

/* ---------- Indonesia (PPh 21 TER + BPJS) ---------- */

const ID = RULES["id-salary"].data;
export const ID_STATUSES = Object.values(ID.categories).flat();

export function indonesiaSalary(gross: number, status: string) {
  const cat = (Object.entries(ID.categories).find(([, list]) =>
    list.includes(status),
  )?.[0] ?? "A") as keyof typeof ID.ter;
  const e = ID.employerInGross;
  const healthBase = Math.min(gross, ID.employee.healthWageCap);
  // TER is applied to gross pay plus the premiums the employer pays for you
  const bruto = gross + gross * (e.jkkLowest + e.jkm) + healthBase * e.health;
  const row = (ID.ter[cat] as [number | null, number][]).find(
    ([upper]) => upper === null || bruto <= upper,
  )!;
  const pph = bruto * row[1];
  const em = ID.employee;
  const bpjs =
    gross * em.jht +
    Math.min(gross, em.jpWageCap) * em.jp +
    healthBase * em.health;
  return { cat, bruto, rate: row[1], pph, bpjs, net: gross - pph - bpjs };
}

/* ---------- Spain (annual IRPF estimate) ---------- */

const ES = RULES["es-salary"].data;
export type EsRegion = keyof typeof ES.regions;
export const ES_REGIONS = Object.keys(ES.regions) as EsRegion[];

function esWorkReduction(net: number) {
  for (const b of ES.workReduction) {
    if (net <= b.upTo)
      return Math.max(0, b.base - (b.rate ?? 0) * (net - b.from));
  }
  return 0;
}

export function spainSalary(gross: number, region: EsRegion, children: number) {
  const r = ES.ss.rates;
  const ssBase = Math.min(gross, ES.ss.maxMonthlyBase * 12);
  const ss =
    ssBase * (r.commonContingencies + r.unemployment + r.training + r.mei);
  const net = gross - ss;
  const reduction = esWorkReduction(net);
  const base = Math.max(0, net - reduction - ES.otherExpenses);
  const m = ES.minimums;
  let minimum = m.personal;
  for (let i = 0; i < children; i++)
    minimum += m.children[Math.min(i, m.children.length - 1)] * m.childShare;
  // the minimum is taxed at the bottom of each scale and that tax is taken off
  const half = (scale: Bracket[]) =>
    Math.max(
      0,
      progressive(base, scale) - progressive(Math.min(minimum, base), scale),
    );
  const state = half(ES.stateScale as Bracket[]);
  const regional = half(ES.regions[region] as Bracket[]);
  const d = ES.lowIncomeDeduction;
  const lowIncome =
    gross <= d.incomeLimit
      ? Math.max(0, d.max - d.rate * Math.max(0, gross - d.smiYear))
      : 0;
  const irpf = Math.max(0, state + regional - lowIncome);
  return {
    ss,
    reduction,
    base,
    minimum,
    state,
    regional,
    lowIncome: Math.min(lowIncome, state + regional),
    irpf,
    net: gross - ss - irpf,
    effective: gross > 0 ? irpf / gross : 0,
  };
}
