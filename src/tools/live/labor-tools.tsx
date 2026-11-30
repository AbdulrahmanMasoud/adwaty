"use client";

import { useState, type ReactNode } from "react";
import { Choice, Segmented } from "@/components/ui/choice";
import { TextField } from "@/components/ui/fields";
import { AlertBox } from "@/components/ui/toast";
import { useTool } from "@/components/tools/tool-context";
import { fill, formatDecimal } from "@/i18n/format";
import type { Locale } from "@/i18n/locales";
import {
  aguinaldo,
  AGUINALDO_MIN_DAYS,
  MONTH_DAYS,
  saudiEos,
  serviceYears,
  thr,
  uaeGratuity,
} from "@/tools/engine/labor";
import {
  isNum,
  Layout,
  parseDate,
  Stats,
  toUtc,
  useDateState,
  ymdDiff,
  type Ymd,
} from "./calc-shared";
import { Empty, Num } from "./shared";

const money = (l: Locale, x: number) => formatDecimal(l, x, 2);

function Note({ children }: { children: ReactNode }) {
  return <p className="text-sm text-stone-500">{children}</p>;
}

/** Start and end dates, plus the calendar service length between them. */
function useService() {
  const [start, setStart] = useDateState("2020-01-01");
  const [end, setEnd] = useDateState("today");
  const a = parseDate(start);
  const b = parseDate(end);
  const diff: Ymd | null = a && b && toUtc(b) > toUtc(a) ? ymdDiff(a, b) : null;
  return { start, setStart, end, setEnd, diff, bad: !!(a && b) && !diff };
}

function ServiceFields({ s }: { s: ReturnType<typeof useService> }) {
  const { t } = useTool();
  return (
    <>
      <TextField
        label={t.labor.start}
        type="date"
        dir="ltr"
        value={s.start}
        onChange={(e) => s.setStart(e.target.value)}
      />
      <TextField
        label={t.labor.end}
        type="date"
        dir="ltr"
        value={s.end}
        onChange={(e) => s.setEnd(e.target.value)}
      />
    </>
  );
}

function useServiceText() {
  const { t, locale } = useTool();
  return (d: Ymd) =>
    fill(t.labor.ymd, {
      y: formatDecimal(locale, d.y),
      m: formatDecimal(locale, d.m),
      d: formatDecimal(locale, d.d),
    });
}

/* ================= UAE gratuity ================= */

export function UaeGratuity() {
  const { t, locale } = useTool();
  const c = t.uaeGratuity;
  const s = useService();
  const text = useServiceText();
  const [basic, setBasic] = useState<number | "">(10000);
  const [unpaid, setUnpaid] = useState<number | "">(0);
  let results: ReactNode = <Empty text={t.calc.enterValues} />;
  if (s.bad) results = <AlertBox kind="error" title={t.labor.badRange} />;
  else if (s.diff && isNum(basic)) {
    const years = serviceYears(s.diff, isNum(unpaid) ? unpaid : 0);
    const r = uaeGratuity(basic, years);
    results = r.eligible ? (
      <div className="space-y-3">
        <Stats
          items={[
            { label: c.gratuity, value: money(locale, r.amount) },
            {
              label: c.days,
              value: formatDecimal(locale, r.days, 1),
            },
            {
              label: t.labor.service,
              value: formatDecimal(locale, years, 2),
              sub: text(s.diff),
            },
          ]}
        />
        {r.capped && <Note>{c.capped}</Note>}
      </div>
    ) : (
      <AlertBox kind="warn" title={c.notEligible} message={c.notEligibleMsg} />
    );
  }
  return (
    <Layout
      inputs={
        <>
          <ServiceFields s={s} />
          <Num
            label={c.basic}
            value={basic}
            onChange={setBasic}
            step={500}
            decimal
          />
          <Num
            label={c.unpaid}
            value={unpaid}
            onChange={setUnpaid}
            max={10000}
          />
          <Note>{c.note}</Note>
        </>
      }
      results={results}
    />
  );
}

/* ================= Saudi end of service ================= */

export function SaudiEndOfService() {
  const { t, locale } = useTool();
  const c = t.ksaEndOfService;
  const s = useService();
  const text = useServiceText();
  const [wage, setWage] = useState<number | "">(8000);
  const [reason, setReason] = useState<"end" | "resign">("end");
  let results: ReactNode = <Empty text={t.calc.enterValues} />;
  if (s.bad) results = <AlertBox kind="error" title={t.labor.badRange} />;
  else if (s.diff && isNum(wage)) {
    const years = serviceYears(s.diff);
    const r = saudiEos(wage, years, reason);
    results = (
      <div className="space-y-3">
        <Stats
          items={[
            { label: c.award, value: money(locale, r.amount) },
            {
              label: c.share,
              value: c.shares[String(Math.round(r.share * 3)) as "0"],
            },
            { label: c.full, value: money(locale, r.full) },
            {
              label: t.labor.service,
              value: formatDecimal(locale, years, 2),
              sub: text(s.diff),
            },
          ]}
        />
        {reason === "resign" && r.share === 0 && <Note>{c.under2}</Note>}
      </div>
    );
  }
  return (
    <Layout
      inputs={
        <>
          <ServiceFields s={s} />
          <Num
            label={c.wage}
            value={wage}
            onChange={setWage}
            step={500}
            decimal
          />
          <Choice
            label={c.reason}
            value={reason}
            onChange={setReason}
            options={[
              { value: "end", label: c.reasons.end },
              { value: "resign", label: c.reasons.resign },
            ]}
          />
          <Note>{c.note}</Note>
        </>
      }
      results={results}
    />
  );
}

/* ================= Mexico aguinaldo ================= */

export function Aguinaldo() {
  const { t, locale } = useTool();
  const c = t.aguinaldo;
  const [salary, setSalary] = useState<number | "">(12000);
  const [per, setPer] = useState<"month" | "day">("month");
  const [days, setDays] = useState<number | "">(AGUINALDO_MIN_DAYS);
  const [worked, setWorked] = useState<number | "">(365);
  let results: ReactNode = <Empty text={t.calc.enterValues} />;
  if (isNum(salary) && isNum(days) && isNum(worked)) {
    const daily = per === "month" ? salary / MONTH_DAYS : salary;
    results = (
      <div className="space-y-3">
        <Stats
          items={[
            {
              label: c.amount,
              value: money(locale, aguinaldo(daily, days, worked)),
            },
            { label: c.daily, value: money(locale, daily) },
            {
              label: c.full,
              value: money(locale, daily * days),
            },
          ]}
        />
        {days < AGUINALDO_MIN_DAYS && <Note>{c.min}</Note>}
      </div>
    );
  }
  return (
    <Layout
      inputs={
        <>
          <Segmented
            label={c.per}
            value={per}
            onChange={setPer}
            options={[
              { value: "month", label: c.month },
              { value: "day", label: c.day },
            ]}
          />
          <Num
            label={per === "month" ? c.monthly : c.dailyIn}
            value={salary}
            onChange={setSalary}
            step={per === "month" ? 500 : 50}
            decimal
          />
          <Num label={c.days} value={days} onChange={setDays} max={365} />
          <Num label={c.worked} value={worked} onChange={setWorked} max={365} />
          <Note>{c.note}</Note>
        </>
      }
      results={results}
    />
  );
}

/* ================= Indonesia THR ================= */

export function ThrCalc() {
  const { t, locale } = useTool();
  const c = t.thrCalc;
  const [wage, setWage] = useState<number | "">(5000000);
  const [months, setMonths] = useState<number | "">(12);
  let results: ReactNode = <Empty text={t.calc.enterValues} />;
  if (isNum(wage) && isNum(months)) {
    const amount = thr(wage, months);
    results =
      months < 1 ? (
        <AlertBox kind="warn" title={c.none} message={c.noneMsg} />
      ) : (
        <Stats
          items={[
            { label: c.amount, value: money(locale, amount) },
            {
              label: c.share,
              value: `${formatDecimal(locale, Math.min(months, 12))}/${formatDecimal(locale, 12)}`,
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
            label={c.wage}
            value={wage}
            onChange={setWage}
            step={100000}
            decimal
          />
          <Num label={c.months} value={months} onChange={setMonths} max={600} />
          <Note>{c.note}</Note>
        </>
      }
      results={results}
    />
  );
}
