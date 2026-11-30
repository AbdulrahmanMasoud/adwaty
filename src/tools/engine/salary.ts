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
