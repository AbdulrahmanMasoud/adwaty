"use client";

import { useState, useSyncExternalStore, type ReactNode } from "react";
import { Choice, Segmented } from "@/components/ui/choice";
import { Toggle } from "@/components/ui/fields";
import { useTool } from "@/components/tools/tool-context";
import { fill, formatDecimal } from "@/i18n/format";
import type { Locale } from "@/i18n/locales";
import {
  egyptSalary,
  ES_REGIONS,
  spainSalary,
  type EsRegion,
  EG_SI,
  brazilSalary,
  ID_STATUSES,
  indiaSalary,
  indonesiaSalary,
  mexicoSalary,
  saudiSalary,
  ukSalary,
} from "@/tools/engine/salary";
import { isNum, Layout, Stats } from "./calc-shared";
import { Empty, Num } from "./shared";

const money = (l: Locale, x: number) => formatDecimal(l, x, 2);
const pct = (l: Locale, x: number) =>
  `${formatDecimal(l, x * 100, 2)}${l === "ar" ? "٪" : "%"}`;

const noop = () => () => {};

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

/* ================= Saudi Arabia ================= */

export function SaudiSalary() {
  const { t, locale } = useTool();
  const c = t.saudiSalary;
  const [basic, setBasic] = useState<number | "">(10000);
  const [housing, setHousing] = useState<number | "">(2500);
  const [other, setOther] = useState<number | "">(1000);
  const [kind, setKind] = useState<"legacy" | "new" | "expat">("new");
  const today = useSyncExternalStore(
    noop,
    () => new Date().toISOString().slice(0, 10),
    () => "",
  );
  let results: ReactNode = <Empty text={t.calc.enterValues} />;
  if (today && isNum(basic)) {
    const r = saudiSalary(
      basic,
      isNum(housing) ? housing : 0,
      isNum(other) ? other : 0,
      kind,
      today,
    );
    results = (
      <Stats
        items={[
          { label: c.net, value: money(locale, r.net) },
          {
            label: c.gosi,
            value: money(locale, r.gosi),
            sub: fill(c.rates, {
              p: pct(locale, r.pension),
              s: pct(locale, r.saned),
            }),
          },
          { label: c.wage, value: money(locale, r.wage) },
          { label: c.gross, value: money(locale, r.gross) },
        ]}
      />
    );
  }
  return (
    <Layout
      inputs={
        <>
          <Num label={c.basic} value={basic} onChange={setBasic} decimal />
          <Num
            label={c.housing}
            value={housing}
            onChange={setHousing}
            decimal
          />
          <Num label={c.other} value={other} onChange={setOther} decimal />
          <Choice
            label={c.kind}
            value={kind}
            onChange={setKind}
            options={[
              { value: "new", label: c.kinds.new },
              { value: "legacy", label: c.kinds.legacy },
              { value: "expat", label: c.kinds.expat },
            ]}
          />
          <Note>{c.note}</Note>
        </>
      }
      results={results}
    />
  );
}

/* ================= Brazil ================= */

export function BrazilSalary() {
  const { t, locale } = useTool();
  const c = t.brazilSalary;
  const [gross, setGross] = useState<number | "">(6000);
  const [deps, setDeps] = useState<number | "">(0);
  let results: ReactNode = <Empty text={t.calc.enterValues} />;
  if (isNum(gross)) {
    const r = brazilSalary(gross, isNum(deps) ? deps : 0);
    results = (
      <Stats
        items={[
          { label: c.net, value: money(locale, r.net) },
          { label: c.inss, value: money(locale, r.inss) },
          {
            label: c.irrf,
            value: money(locale, r.irrf),
            sub:
              r.reduction > 0
                ? fill(c.reduced, { x: money(locale, r.reduction) })
                : undefined,
          },
          {
            label: c.base,
            value: money(locale, r.base),
            sub: r.useSimple ? c.simple : c.legal,
          },
        ]}
      />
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
            step={100}
            decimal
          />
          <Num label={c.deps} value={deps} onChange={setDeps} max={20} />
          <Note>{c.note}</Note>
        </>
      }
      results={results}
    />
  );
}

/* ================= Mexico ================= */

export function MexicoSalary() {
  const { t, locale } = useTool();
  const c = t.mexicoSalary;
  const [gross, setGross] = useState<number | "">(15000);
  let results: ReactNode = <Empty text={t.calc.enterValues} />;
  if (isNum(gross)) {
    const r = mexicoSalary(gross);
    results = (
      <Stats
        items={[
          { label: c.net, value: money(locale, r.net) },
          {
            label: c.isr,
            value: money(locale, r.isrNet),
            sub:
              r.subsidy > 0
                ? fill(c.subsidy, { x: money(locale, r.subsidy) })
                : undefined,
          },
          { label: c.imss, value: money(locale, r.imss) },
          { label: c.isrGross, value: money(locale, r.isr) },
        ]}
      />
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
          <Note>{c.note}</Note>
        </>
      }
      results={results}
    />
  );
}

/* ================= Indonesia ================= */

export function IndonesiaSalary() {
  const { t, locale } = useTool();
  const c = t.indonesiaSalary;
  const [gross, setGross] = useState<number | "">(10000000);
  const [status, setStatus] = useState("TK/0");
  let results: ReactNode = <Empty text={t.calc.enterValues} />;
  if (isNum(gross)) {
    const r = indonesiaSalary(gross, status);
    results = (
      <Stats
        items={[
          { label: c.net, value: money(locale, r.net) },
          {
            label: c.pph,
            value: money(locale, r.pph),
            sub: fill(c.ter, { cat: r.cat, p: pct(locale, r.rate) }),
          },
          { label: c.bpjs, value: money(locale, r.bpjs) },
          { label: c.bruto, value: money(locale, r.bruto) },
        ]}
      />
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
            step={500000}
            decimal
          />
          <Choice
            label={c.status}
            value={status}
            onChange={setStatus}
            options={ID_STATUSES.map((s) => ({
              value: s,
              label: `${s} · ${fill(s.startsWith("K") ? c.married : c.single, { n: formatDecimal(locale, Number(s.split("/")[1])) })}`,
            }))}
          />
          <Note>{c.note}</Note>
        </>
      }
      results={results}
    />
  );
}

/* ================= Spain ================= */

export function SpainSalary() {
  const { t, locale } = useTool();
  const c = t.spainSalary;
  const s = t.salaryShared;
  const [gross, setGross] = useState<number | "">(30000);
  const [region, setRegion] = useState<EsRegion>("madrid");
  const [kids, setKids] = useState<number | "">(0);
  const [pays, setPays] = useState<"12" | "14">("14");
  let results: ReactNode = <Empty text={t.calc.enterValues} />;
  if (isNum(gross)) {
    const r = spainSalary(gross, region, isNum(kids) ? kids : 0);
    const n = Number(pays);
    results = (
      <div className="space-y-3">
        <Stats
          items={[
            {
              label: fill(c.perPay, { n: formatDecimal(locale, n) }),
              value: money(locale, r.net / n),
              sub: fill(s.perYear, { x: money(locale, r.net) }),
            },
            {
              label: c.irpf,
              value: money(locale, r.irpf),
              sub: fill(c.effective, { p: pct(locale, r.effective) }),
            },
            { label: c.ss, value: money(locale, r.ss) },
            {
              label: c.split,
              value: `${money(locale, r.state)} + ${money(locale, r.regional)}`,
            },
            { label: c.base, value: money(locale, r.base) },
          ]}
        />
        {r.lowIncome > 0 && (
          <Note>{fill(c.lowIncome, { x: money(locale, r.lowIncome) })}</Note>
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
            step={1000}
            decimal
          />
          <Choice
            label={c.region}
            value={region}
            onChange={setRegion}
            options={ES_REGIONS.map((x) => ({
              value: x,
              label: c.regions[x],
            }))}
          />
          <Num label={c.kids} value={kids} onChange={setKids} max={10} />
          <Segmented
            label={c.pays}
            value={pays}
            onChange={setPays}
            options={[
              { value: "14", label: c.pays14 },
              { value: "12", label: c.pays12 },
            ]}
          />
          <Note>{c.note}</Note>
        </>
      }
      results={results}
    />
  );
}
