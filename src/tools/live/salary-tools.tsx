"use client";

import { useState, type ReactNode } from "react";
import { Segmented } from "@/components/ui/choice";
import { Toggle } from "@/components/ui/fields";
import { useTool } from "@/components/tools/tool-context";
import { fill, formatDecimal } from "@/i18n/format";
import type { Locale } from "@/i18n/locales";
import {
  egyptSalary,
  EG_SI,
  indiaSalary,
  ukSalary,
} from "@/tools/engine/salary";
import { isNum, Layout, Stats } from "./calc-shared";
import { Empty, Num } from "./shared";

const money = (l: Locale, x: number) => formatDecimal(l, x, 2);
const pct = (l: Locale, x: number) =>
  `${formatDecimal(l, x * 100, 1)}${l === "ar" ? "٪" : "%"}`;

function Note({ children }: { children: ReactNode }) {
  return <p className="text-sm text-stone-500">{children}</p>;
}

/* ================= Egypt ================= */

export function EgyptSalary() {
  const { t, locale } = useTool();
  const c = t.egyptSalary;
  const [gross, setGross] = useState<number | "">(15000);
  const [insured, setInsured] = useState(true);
  const [wage, setWage] = useState<number | "">("");
  let results: ReactNode = <Empty text={t.calc.enterValues} />;
  if (isNum(gross)) {
    const r = egyptSalary(gross, insured ? (isNum(wage) ? wage : gross) : null);
    results = (
      <div className="space-y-3">
        <Stats
          items={[
            { label: c.net, value: money(locale, r.net) },
            {
              label: c.tax,
              value: money(locale, r.tax),
              sub: fill(c.effective, { p: pct(locale, r.effectiveRate) }),
            },
            {
              label: c.insurance,
              value: money(locale, r.insurance),
              sub: insured
                ? fill(c.onWage, { w: money(locale, r.insured) })
                : undefined,
            },
            { label: c.martyrs, value: money(locale, r.martyrs) },
            { label: c.netYear, value: money(locale, r.net * 12) },
          ]}
        />
        {insured && isNum(wage) === false && gross > EG_SI.maxWage && (
          <Note>{fill(c.capped, { max: money(locale, EG_SI.maxWage) })}</Note>
        )}
      </div>
    );
  }
  return (
    <Layout
      inputs={
        <>
          <Num
            label={c.gross}
            value={gross}
            onChange={setGross}
            step={500}
            decimal
          />
          <Toggle label={c.insured} checked={insured} onChange={setInsured} />
          {insured && (
            <Num
              label={c.wage}
              value={wage}
              onChange={setWage}
              step={500}
              decimal
            />
          )}
          <Note>
            {fill(c.note, {
              min: money(locale, EG_SI.minWage),
              max: money(locale, EG_SI.maxWage),
            })}
          </Note>
        </>
      }
      results={results}
    />
  );
}

/* ---------- shared: yearly or monthly pay ---------- */

function usePay(initial: number) {
  const [amount, setAmount] = useState<number | "">(initial);
  const [per, setPer] = useState<"year" | "month">("year");
  const yearly = isNum(amount) ? (per === "year" ? amount : amount * 12) : null;
  return { amount, setAmount, per, setPer, yearly };
}

function PayInputs({
  pay,
  label,
}: {
  pay: ReturnType<typeof usePay>;
  label: string;
}) {
  const { t } = useTool();
  const s = t.salaryShared;
  return (
    <>
      <Segmented
        label={s.per}
        value={pay.per}
        onChange={pay.setPer}
        options={[
          { value: "year", label: s.year },
          { value: "month", label: s.month },
        ]}
      />
      <Num
        label={label}
        value={pay.amount}
        onChange={pay.setAmount}
        step={pay.per === "year" ? 1000 : 100}
        decimal
      />
    </>
  );
}

/* ================= United Kingdom ================= */

export function UkSalary() {
  const { t, locale } = useTool();
  const c = t.ukSalary;
  const s = t.salaryShared;
  const pay = usePay(35000);
  let results: ReactNode = <Empty text={t.calc.enterValues} />;
  if (pay.yearly !== null) {
    const r = ukSalary(pay.yearly);
    results = (
      <div className="space-y-3">
        <Stats
          items={[
            {
              label: s.netMonth,
              value: money(locale, r.net / 12),
              sub: fill(s.perYear, { x: money(locale, r.net) }),
            },
            {
              label: c.tax,
              value: money(locale, r.tax / 12),
              sub: fill(s.perYear, { x: money(locale, r.tax) }),
            },
            {
              label: c.ni,
              value: money(locale, r.ni / 12),
              sub: fill(s.perYear, { x: money(locale, r.ni) }),
            },
            { label: c.allowance, value: money(locale, r.allowance) },
            {
              label: s.effective,
              value: pct(locale, (r.tax + r.ni) / (pay.yearly || 1)),
            },
          ]}
        />
      </div>
    );
  }
  return (
    <Layout
      inputs={
        <>
          <PayInputs pay={pay} label={c.gross} />
          <Note>{c.note}</Note>
        </>
      }
      results={results}
    />
  );
}

/* ================= India ================= */

export function IndiaSalary() {
  const { t, locale } = useTool();
  const c = t.indiaSalary;
  const s = t.salaryShared;
  const pay = usePay(1500000);
  let results: ReactNode = <Empty text={t.calc.enterValues} />;
  if (pay.yearly !== null) {
    const r = indiaSalary(pay.yearly);
    results = (
      <div className="space-y-3">
        <Stats
          items={[
            {
              label: s.netMonth,
              value: money(locale, r.net / 12),
              sub: fill(s.perYear, { x: money(locale, r.net) }),
            },
            {
              label: c.tax,
              value: money(locale, r.tax),
              sub: fill(c.taxMonth, { x: money(locale, r.tax / 12) }),
            },
            { label: c.taxable, value: money(locale, r.taxable) },
            { label: c.rebate, value: money(locale, r.rebate) },
            { label: c.cess, value: money(locale, r.cess) },
          ]}
        />
        {r.surchargeMissing && <Note>{c.surcharge}</Note>}
      </div>
    );
  }
  return (
    <Layout
      inputs={
        <>
          <PayInputs pay={pay} label={c.gross} />
          <Note>{c.note}</Note>
        </>
      }
      results={results}
    />
  );
}
