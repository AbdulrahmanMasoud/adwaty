"use client";

import { useState, type ReactNode } from "react";
import { Plus, Trash2 } from "lucide-react";
import { Choice, Segmented } from "@/components/ui/choice";
import { TextField, Toggle } from "@/components/ui/fields";
import { AlertBox } from "@/components/ui/toast";
import { useTool } from "@/components/tools/tool-context";
import { fill, formatDecimal, formatNumber, intlLocale } from "@/i18n/format";
import type { Locale } from "@/i18n/locales";
import {
  daysBetween,
  isNum,
  iso,
  Layout,
  parseDate,
  Stats,
  toUtc,
  useDateState,
  useToday,
  type Ymd,
} from "./calc-shared";
import { btn, Empty, Num } from "./shared";

const money = (l: Locale, x: number) => formatDecimal(l, x, 2);
const num = (l: Locale, x: number, d = 0) => formatDecimal(l, x, d);

function Note({ children }: { children: ReactNode }) {
  return <p className="text-sm text-stone-500">{children}</p>;
}

function dateLabel(l: Locale, a: Ymd, withHijri = false) {
  const fmt = (cal?: string) =>
    new Intl.DateTimeFormat(intlLocale(l) + (cal ? `-u-ca-${cal}` : ""), {
      weekday: "long",
      day: "numeric",
      month: "long",
      year: "numeric",
      timeZone: "UTC",
    }).format(toUtc(a));
  return withHijri ? `${fmt()} · ${fmt("islamic-umalqura")}` : fmt();
}

const addDays = (a: Ymd, n: number): Ymd => {
  const d = new Date(toUtc(a) + n * 864e5);
  return { y: d.getUTCFullYear(), m: d.getUTCMonth() + 1, d: d.getUTCDate() };
};

/* ================= Time card ================= */

type Shift = { start: string; end: string; brk: number | "" };

const mins = (s: string) => {
  const m = /^(\d{1,2}):(\d{2})/.exec(s);
  return m ? +m[1] * 60 + +m[2] : null;
};

export function TimeCard() {
  const { t, locale } = useTool();
  const c = t.timeCard;
  const [rows, setRows] = useState<Shift[]>(
    Array.from({ length: 5 }, () => ({
      start: "09:00",
      end: "17:00",
      brk: 30,
    })),
  );
  const [rate, setRate] = useState<number | "">(15);
  const [limit, setLimit] = useState<number | "">(40);
  const [mult, setMult] = useState<number | "">(1.5);
  const hm = (m: number) =>
    `${formatNumber(locale, Math.floor(m / 60))}:${formatNumber(locale, Math.round(m % 60), { minimumIntegerDigits: 2 })}`;

  const worked = rows.map((r) => {
    const a = mins(r.start);
    const b = mins(r.end);
    if (a === null || b === null) return 0;
    const span = b >= a ? b - a : b + 1440 - a; // past midnight
    return Math.max(0, span - (isNum(r.brk) ? r.brk : 0));
  });
  const total = worked.reduce((x, y) => x + y, 0);
  const cap = isNum(limit) ? limit * 60 : Infinity;
  const regular = Math.min(total, cap);
  const over = Math.max(0, total - cap);
  const pay =
    isNum(rate) && isNum(mult)
      ? (regular / 60) * rate + (over / 60) * rate * mult
      : null;
  const set = (i: number, p: Partial<Shift>) =>
    setRows((l) => l.map((r, k) => (k === i ? { ...r, ...p } : r)));

  return (
    <Layout
      inputs={
        <>
          <ul className="space-y-3">
            {rows.map((r, i) => (
              <li key={i} className="space-y-2 rounded-2xl bg-stone-50 p-3">
                <div className="flex items-center justify-between">
                  <span className="text-sm font-bold">
                    {fill(c.day, { n: formatNumber(locale, i + 1) })}
                    <bdi dir="ltr" className="ms-2 font-normal text-stone-500">
                      {hm(worked[i])}
                    </bdi>
                  </span>
                  <button
                    type="button"
                    className="grid size-9 place-items-center rounded-full bg-white text-stone-500 transition hover:text-red-500"
                    aria-label={c.remove}
                    onClick={() => setRows((l) => l.filter((_, k) => k !== i))}
                  >
                    <Trash2 className="size-4" aria-hidden="true" />
                  </button>
                </div>
                <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                  <TextField
                    label={c.start}
                    type="time"
                    dir="ltr"
                    value={r.start}
                    onChange={(e) => set(i, { start: e.target.value })}
                  />
                  <TextField
                    label={c.end}
                    type="time"
                    dir="ltr"
                    value={r.end}
                    onChange={(e) => set(i, { end: e.target.value })}
                  />
                  <div className="col-span-2 sm:col-span-1">
                    <TextField
                      label={c.break}
                      type="number"
                      inputMode="numeric"
                      dir="ltr"
                      min={0}
                      value={r.brk}
                      onChange={(e) =>
                        set(i, {
                          brk:
                            e.target.value === ""
                              ? ""
                              : Math.max(0, +e.target.value),
                        })
                      }
                    />
                  </div>
                </div>
              </li>
            ))}
          </ul>
          <button
            type="button"
            className={btn()}
            onClick={() =>
              setRows((l) => [
                ...l,
                { ...(l.at(-1) ?? { start: "09:00", end: "17:00", brk: 30 }) },
              ])
            }
          >
            <Plus className="size-4" aria-hidden="true" /> {c.add}
          </button>
          <Num label={c.rate} value={rate} onChange={setRate} decimal />
          <div className="grid grid-cols-2 gap-3">
            <Num label={c.limit} value={limit} onChange={setLimit} max={168} />
            <Num
              label={c.mult}
              value={mult}
              onChange={setMult}
              step={0.25}
              decimal
            />
          </div>
        </>
      }
      results={
        <Stats
          items={[
            {
              label: c.total,
              value: hm(total),
              sub: fill(c.hours, { n: num(locale, total / 60, 2) }),
            },
            { label: c.regular, value: hm(regular) },
            { label: c.overtime, value: hm(over) },
            ...(pay !== null
              ? [{ label: c.pay, value: money(locale, pay) }]
              : []),
          ]}
        />
      }
    />
  );
}

/* ================= Mortgage ================= */

export function Mortgage() {
  const { t, locale } = useTool();
  const c = t.mortgage;
  const [price, setPrice] = useState<number | "">(300000);
  const [down, setDown] = useState<number | "">(20);
  const [rate, setRate] = useState<number | "">(6.5);
  const [years, setYears] = useState<number | "">(30);
  const [tax, setTax] = useState<number | "">(1.1);
  const [ins, setIns] = useState<number | "">(1500);
  const [pmi, setPmi] = useState<number | "">(0.5);

  let results: ReactNode = <Empty text={t.calc.enterValues} />;
  if (
    isNum(price) &&
    isNum(down) &&
    isNum(rate) &&
    isNum(years) &&
    price > 0 &&
    years > 0 &&
    down < 100
  ) {
    const loan = price * (1 - down / 100);
    const n = Math.round(years * 12);
    const r = rate / 100 / 12;
    const pi = r === 0 ? loan / n : (loan * r) / (1 - Math.pow(1 + r, -n));
    const taxM = isNum(tax) ? (price * tax) / 100 / 12 : 0;
    const insM = isNum(ins) ? ins / 12 : 0;
    const pmiM = down < 20 && isNum(pmi) ? (loan * pmi) / 100 / 12 : 0;
    // balance at the end of each year
    const rows: { y: number; bal: number }[] = [];
    let bal = loan;
    for (let m = 1; m <= n; m++) {
      bal = bal * (1 + r) - pi;
      if (m % 12 === 0 || m === n)
        rows.push({ y: Math.ceil(m / 12), bal: Math.max(0, bal) });
    }
    const pick = rows.filter(
      (row, i) => row.y % 5 === 0 || i === 0 || i === rows.length - 1,
    );
    results = (
      <div className="space-y-3">
        <Stats
          items={[
            { label: c.monthly, value: money(locale, pi + taxM + insM + pmiM) },
            { label: c.pi, value: money(locale, pi) },
            { label: c.taxIns, value: money(locale, taxM + insM) },
            ...(pmiM ? [{ label: c.pmiM, value: money(locale, pmiM) }] : []),
            { label: c.loan, value: money(locale, loan) },
            { label: c.interest, value: money(locale, pi * n - loan) },
          ]}
        />
        <table className="w-full overflow-hidden rounded-2xl border border-stone-200 bg-white text-sm">
          <thead className="bg-stone-50">
            <tr>
              <th className="p-2 text-start">{c.year}</th>
              <th className="p-2 text-start">{c.balance}</th>
            </tr>
          </thead>
          <tbody>
            {pick.map((row) => (
              <tr key={row.y} className="border-t border-stone-100">
                <td className="p-2">{formatNumber(locale, row.y)}</td>
                <td className="p-2">{money(locale, row.bal)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    );
  }
  return (
    <Layout
      inputs={
        <>
          <Num
            label={c.price}
            value={price}
            onChange={setPrice}
            step={5000}
            decimal
          />
          <Num
            label={c.down}
            value={down}
            onChange={setDown}
            max={99}
            decimal
            unit="%"
          />
          <Num
            label={c.rate}
            value={rate}
            onChange={setRate}
            max={30}
            step={0.125}
            decimal
            unit="%"
          />
          <Num label={c.years} value={years} onChange={setYears} max={40} />
          <Num
            label={c.tax}
            value={tax}
            onChange={setTax}
            max={10}
            step={0.1}
            decimal
            unit="%"
          />
          <Num label={c.ins} value={ins} onChange={setIns} step={100} decimal />
          {isNum(down) && down < 20 && (
            <Num
              label={c.pmi}
              value={pmi}
              onChange={setPmi}
              max={3}
              step={0.1}
              decimal
              unit="%"
            />
          )}
          <Note>{c.hint}</Note>
        </>
      }
      results={results}
    />
  );
}

/* ================= Monthly investment (SIP) ================= */

export function Sip() {
  const { t, locale } = useTool();
  const c = t.sip;
  const [monthly, setMonthly] = useState<number | "">(1000);
  const [rate, setRate] = useState<number | "">(12);
  const [years, setYears] = useState<number | "">(10);
  const [step, setStep] = useState<number | "">(0);
  let results: ReactNode = <Empty text={t.calc.enterValues} />;
  if (isNum(monthly) && isNum(rate) && isNum(years) && years > 0) {
    const r = rate / 100 / 12;
    let value = 0;
    let paid = 0;
    let amt = monthly;
    for (let m = 0; m < Math.round(years * 12); m++) {
      if (m && m % 12 === 0 && isNum(step)) amt *= 1 + step / 100;
      value = (value + amt) * (1 + r); // paid at the start of each month
      paid += amt;
    }
    results = (
      <Stats
        items={[
          { label: c.value, value: money(locale, value) },
          { label: c.paid, value: money(locale, paid) },
          { label: c.gain, value: money(locale, value - paid) },
        ]}
      />
    );
  }
  return (
    <Layout
      inputs={
        <>
          <Num
            label={c.monthly}
            value={monthly}
            onChange={setMonthly}
            step={100}
            decimal
          />
          <Num
            label={c.rate}
            value={rate}
            onChange={setRate}
            max={50}
            step={0.5}
            decimal
            unit="%"
          />
          <Num label={c.years} value={years} onChange={setYears} max={50} />
          <Num
            label={c.step}
            value={step}
            onChange={setStep}
            max={50}
            decimal
            unit="%"
          />
          <Note>{c.hint}</Note>
        </>
      }
      results={results}
    />
  );
}

/* ================= Savings goal ================= */

export function Savings() {
  const { t, locale } = useTool();
  const c = t.savings;
  const [mode, setMode] = useState<"time" | "monthly">("time");
  const [goal, setGoal] = useState<number | "">(50000);
  const [have, setHave] = useState<number | "">(5000);
  const [monthly, setMonthly] = useState<number | "">(2000);
  const [months, setMonths] = useState<number | "">(24);
  const [rate, setRate] = useState<number | "">(0);
  const r = isNum(rate) ? rate / 100 / 12 : 0;
  let results: ReactNode = <Empty text={t.calc.enterValues} />;
  if (isNum(goal) && isNum(have)) {
    if (have >= goal) results = <AlertBox kind="success" title={c.already} />;
    else if (mode === "time" && isNum(monthly) && monthly > 0) {
      let bal = have;
      let m = 0;
      while (bal < goal && m < 1200) {
        bal = bal * (1 + r) + monthly;
        m++;
      }
      results =
        m >= 1200 ? (
          <AlertBox kind="warn" title={c.tooLong} />
        ) : (
          <Stats
            items={[
              {
                label: c.time,
                value: fill(c.ym, {
                  y: formatNumber(locale, Math.floor(m / 12)),
                  m: formatNumber(locale, m % 12),
                }),
              },
              { label: c.months, value: formatNumber(locale, m) },
              { label: c.deposits, value: money(locale, monthly * m) },
            ]}
          />
        );
    } else if (mode === "monthly" && isNum(months) && months > 0) {
      const fv = have * Math.pow(1 + r, months);
      const need =
        r === 0
          ? (goal - fv) / months
          : ((goal - fv) * r) / (Math.pow(1 + r, months) - 1);
      results = (
        <Stats
          items={[
            { label: c.perMonth, value: money(locale, Math.max(0, need)) },
            {
              label: c.deposits,
              value: money(locale, Math.max(0, need) * months),
            },
          ]}
        />
      );
    }
  }
  return (
    <Layout
      inputs={
        <>
          <Segmented
            label={c.question}
            value={mode}
            onChange={setMode}
            options={[
              { value: "time", label: c.howLong },
              { value: "monthly", label: c.howMuch },
            ]}
          />
          <Num
            label={c.goal}
            value={goal}
            onChange={setGoal}
            step={1000}
            decimal
          />
          <Num
            label={c.have}
            value={have}
            onChange={setHave}
            step={1000}
            decimal
          />
          {mode === "time" ? (
            <Num
              label={c.monthly}
              value={monthly}
              onChange={setMonthly}
              step={100}
              decimal
            />
          ) : (
            <Num
              label={c.inMonths}
              value={months}
              onChange={setMonths}
              max={600}
            />
          )}
          <Num
            label={c.rate}
            value={rate}
            onChange={setRate}
            max={50}
            step={0.5}
            decimal
            unit="%"
          />
        </>
      }
      results={results}
    />
  );
}

/* ================= Profit margin ================= */

export function ProfitMargin() {
  const { t, locale } = useTool();
  const c = t.profitMargin;
  const [mode, setMode] = useState<"price" | "target">("price");
  const [cost, setCost] = useState<number | "">(80);
  const [price, setPrice] = useState<number | "">(100);
  const [target, setTarget] = useState<number | "">(25);
  const pct = (x: number) => `${num(locale, x, 2)}%`;
  let results: ReactNode = <Empty text={t.calc.enterValues} />;
  if (mode === "price" && isNum(cost) && isNum(price) && price > 0) {
    const profit = price - cost;
    results = (
      <Stats
        items={[
          { label: c.margin, value: pct((profit / price) * 100) },
          { label: c.profit, value: money(locale, profit) },
          {
            label: c.markup,
            value: cost > 0 ? pct((profit / cost) * 100) : "—",
          },
        ]}
      />
    );
  } else if (
    mode === "target" &&
    isNum(cost) &&
    isNum(target) &&
    target < 100
  ) {
    const p = cost / (1 - target / 100);
    results = (
      <Stats
        items={[
          { label: c.sellAt, value: money(locale, p) },
          { label: c.profit, value: money(locale, p - cost) },
          {
            label: c.markup,
            value: cost > 0 ? pct(((p - cost) / cost) * 100) : "—",
          },
        ]}
      />
    );
  }
  return (
    <Layout
      inputs={
        <>
          <Segmented
            label={c.question}
            value={mode}
            onChange={setMode}
            options={[
              { value: "price", label: c.fromPrice },
              { value: "target", label: c.fromMargin },
            ]}
          />
          <Num label={c.cost} value={cost} onChange={setCost} decimal />
          {mode === "price" ? (
            <Num label={c.price} value={price} onChange={setPrice} decimal />
          ) : (
            <Num
              label={c.target}
              value={target}
              onChange={setTarget}
              max={99}
              decimal
              unit="%"
            />
          )}
          <Note>{c.hint}</Note>
        </>
      }
      results={results}
    />
  );
}

/* ================= ROI ================= */

export function Roi() {
  const { t, locale } = useTool();
  const c = t.roi;
  const [inv, setInv] = useState<number | "">(10000);
  const [ret, setRet] = useState<number | "">(13500);
  const [years, setYears] = useState<number | "">(2);
  let results: ReactNode = <Empty text={t.calc.enterValues} />;
  if (isNum(inv) && isNum(ret) && inv > 0) {
    const gain = ret - inv;
    const annual =
      isNum(years) && years > 0 && ret > 0
        ? (Math.pow(ret / inv, 1 / years) - 1) * 100
        : null;
    results = (
      <Stats
        items={[
          { label: c.roi, value: `${num(locale, (gain / inv) * 100, 2)}%` },
          { label: c.gain, value: money(locale, gain) },
          ...(annual !== null
            ? [{ label: c.annual, value: `${num(locale, annual, 2)}%` }]
            : []),
        ]}
      />
    );
  }
  return (
    <Layout
      inputs={
        <>
          <Num
            label={c.invested}
            value={inv}
            onChange={setInv}
            step={1000}
            decimal
          />
          <Num
            label={c.returned}
            value={ret}
            onChange={setRet}
            step={1000}
            decimal
          />
          <Num
            label={c.years}
            value={years}
            onChange={setYears}
            max={100}
            decimal
          />
          <Note>{c.hint}</Note>
        </>
      }
      results={results}
    />
  );
}

/* ================= Bill split ================= */

export function BillSplit() {
  const { t, locale } = useTool();
  const c = t.billSplit;
  const [bill, setBill] = useState<number | "">(850);
  const [service, setService] = useState<number | "">(12);
  const [tip, setTip] = useState<number | "">(10);
  const [people, setPeople] = useState<number | "">(4);
  const [roundUp, setRoundUp] = useState(false);
  let results: ReactNode = <Empty text={t.calc.enterValues} />;
  if (isNum(bill) && isNum(people) && people > 0) {
    const s = isNum(service) ? (bill * service) / 100 : 0;
    const tp = isNum(tip) ? ((bill + s) * tip) / 100 : 0;
    const total = bill + s + tp;
    const each = roundUp ? Math.ceil(total / people) : total / people;
    results = (
      <Stats
        items={[
          { label: c.each, value: money(locale, each) },
          { label: c.total, value: money(locale, total) },
          { label: c.serviceAmt, value: money(locale, s) },
          { label: c.tipAmt, value: money(locale, tp) },
        ]}
      />
    );
  }
  return (
    <Layout
      inputs={
        <>
          <Num
            label={c.bill}
            value={bill}
            onChange={setBill}
            step={10}
            decimal
          />
          <Num
            label={c.service}
            value={service}
            onChange={setService}
            max={50}
            decimal
            unit="%"
          />
          <Num
            label={c.tip}
            value={tip}
            onChange={setTip}
            max={50}
            decimal
            unit="%"
          />
          <Num
            label={c.people}
            value={people}
            onChange={setPeople}
            min={1}
            max={100}
          />
          <Toggle label={c.roundUp} checked={roundUp} onChange={setRoundUp} />
        </>
      }
      results={results}
    />
  );
}

/* ================= Fuel cost ================= */

export function FuelCost() {
  const { t, locale } = useTool();
  const c = t.fuelCost;
  const [dist, setDist] = useState<number | "">(250);
  const [unit, setUnit] = useState<"l100" | "kml">("l100");
  const [eco, setEco] = useState<number | "">(8);
  const [price, setPrice] = useState<number | "">(15);
  const [round, setRound] = useState(true);
  const [people, setPeople] = useState<number | "">(1);
  let results: ReactNode = <Empty text={t.calc.enterValues} />;
  if (isNum(dist) && isNum(eco) && eco > 0 && isNum(price)) {
    const km = dist * (round ? 2 : 1);
    const liters = unit === "l100" ? (km * eco) / 100 : km / eco;
    const cost = liters * price;
    results = (
      <Stats
        items={[
          { label: c.cost, value: money(locale, cost) },
          { label: c.liters, value: num(locale, liters, 1) },
          { label: c.km, value: num(locale, km) },
          ...(isNum(people) && people > 1
            ? [{ label: c.each, value: money(locale, cost / people) }]
            : []),
        ]}
      />
    );
  }
  return (
    <Layout
      inputs={
        <>
          <Num
            label={c.distance}
            value={dist}
            onChange={setDist}
            step={10}
            decimal
            unit="km"
          />
          <Toggle label={c.round} checked={round} onChange={setRound} />
          <Segmented
            label={c.unit}
            value={unit}
            onChange={setUnit}
            options={[
              { value: "l100", label: c.l100 },
              { value: "kml", label: c.kml },
            ]}
          />
          <Num label={c.eco} value={eco} onChange={setEco} step={0.5} decimal />
          <Num
            label={c.price}
            value={price}
            onChange={setPrice}
            step={0.25}
            decimal
          />
          <Num
            label={c.people}
            value={people}
            onChange={setPeople}
            min={1}
            max={20}
          />
        </>
      }
      results={results}
    />
  );
}

/* ================= Paint ================= */

export function PaintCalc() {
  const { t, locale } = useTool();
  const c = t.paint;
  const [len, setLen] = useState<number | "">(4);
  const [wid, setWid] = useState<number | "">(3.5);
  const [hei, setHei] = useState<number | "">(2.8);
  const [doors, setDoors] = useState<number | "">(1);
  const [wins, setWins] = useState<number | "">(1);
  const [coats, setCoats] = useState<number | "">(2);
  const [cover, setCover] = useState<number | "">(10);
  const [ceiling, setCeiling] = useState(false);
  let results: ReactNode = <Empty text={t.calc.enterValues} />;
  if (
    isNum(len) &&
    isNum(wid) &&
    isNum(hei) &&
    isNum(coats) &&
    isNum(cover) &&
    cover > 0
  ) {
    const walls = 2 * (len + wid) * hei;
    const gaps =
      (isNum(doors) ? doors : 0) * 1.9 + (isNum(wins) ? wins : 0) * 1.5;
    const area = Math.max(0, walls - gaps) + (ceiling ? len * wid : 0);
    const liters = ((area * coats) / cover) * 1.1; // 10% for waste
    results = (
      <Stats
        items={[
          {
            label: c.liters,
            value: num(locale, Math.ceil(liters * 10) / 10, 1),
          },
          { label: c.area, value: `${num(locale, area, 1)} m²` },
          {
            label: c.cans,
            value: formatNumber(locale, Math.ceil(liters / 4)),
            sub: c.cansSub,
          },
        ]}
      />
    );
  }
  return (
    <Layout
      inputs={
        <>
          <div className="grid grid-cols-3 gap-2">
            <Num
              label={c.len}
              value={len}
              onChange={setLen}
              step={0.1}
              decimal
              unit="m"
            />
            <Num
              label={c.wid}
              value={wid}
              onChange={setWid}
              step={0.1}
              decimal
              unit="m"
            />
            <Num
              label={c.hei}
              value={hei}
              onChange={setHei}
              step={0.1}
              decimal
              unit="m"
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <Num label={c.doors} value={doors} onChange={setDoors} max={20} />
            <Num label={c.windows} value={wins} onChange={setWins} max={20} />
          </div>
          <Num
            label={c.coats}
            value={coats}
            onChange={setCoats}
            min={1}
            max={5}
          />
          <Num
            label={c.cover}
            value={cover}
            onChange={setCover}
            decimal
            unit="m²/L"
          />
          <Toggle label={c.ceiling} checked={ceiling} onChange={setCeiling} />
          <Note>{c.hint}</Note>
        </>
      }
      results={results}
    />
  );
}

/* ================= Tiles ================= */

export function TilesCalc() {
  const { t, locale } = useTool();
  const c = t.tiles;
  const [len, setLen] = useState<number | "">(5);
  const [wid, setWid] = useState<number | "">(4);
  const [tw, setTw] = useState<number | "">(60);
  const [th, setTh] = useState<number | "">(60);
  const [waste, setWaste] = useState<number | "">(10);
  const [perBox, setPerBox] = useState<number | "">(4);
  let results: ReactNode = <Empty text={t.calc.enterValues} />;
  if (isNum(len) && isNum(wid) && isNum(tw) && isNum(th) && tw > 0 && th > 0) {
    const area = len * wid;
    const tile = (tw / 100) * (th / 100);
    const count = Math.ceil(
      (area / tile) * (1 + (isNum(waste) ? waste : 0) / 100),
    );
    results = (
      <Stats
        items={[
          { label: c.count, value: formatNumber(locale, count) },
          { label: c.area, value: `${num(locale, area, 2)} m²` },
          ...(isNum(perBox) && perBox > 0
            ? [
                {
                  label: c.boxes,
                  value: formatNumber(locale, Math.ceil(count / perBox)),
                },
              ]
            : []),
        ]}
      />
    );
  }
  return (
    <Layout
      inputs={
        <>
          <div className="grid grid-cols-2 gap-3">
            <Num
              label={c.len}
              value={len}
              onChange={setLen}
              step={0.1}
              decimal
              unit="m"
            />
            <Num
              label={c.wid}
              value={wid}
              onChange={setWid}
              step={0.1}
              decimal
              unit="m"
            />
            <Num
              label={c.tw}
              value={tw}
              onChange={setTw}
              step={5}
              decimal
              unit="cm"
            />
            <Num
              label={c.th}
              value={th}
              onChange={setTh}
              step={5}
              decimal
              unit="cm"
            />
          </div>
          <Num
            label={c.waste}
            value={waste}
            onChange={setWaste}
            max={30}
            unit="%"
          />
          <Num label={c.perBox} value={perBox} onChange={setPerBox} max={100} />
          <Note>{c.hint}</Note>
        </>
      }
      results={results}
    />
  );
}

/* ================= Add days to a date ================= */

export function DateAdd() {
  const { t, locale } = useTool();
  const c = t.dateAdd;
  const [start, setStart] = useDateState("today");
  const [n, setN] = useState<number | "">(30);
  const [unit, setUnit] = useState<"d" | "w" | "m" | "y" | "b">("d");
  const [dir, setDir] = useState<"add" | "sub">("add");
  const [weekend, setWeekend] = useState<"fs" | "ss">(
    locale === "ar" ? "fs" : "ss",
  );
  const a = parseDate(start);
  let results: ReactNode = <Empty text={t.calc.enterValues} />;
  if (a && isNum(n)) {
    const sign = dir === "add" ? 1 : -1;
    let out: Ymd;
    if (unit === "d" || unit === "w")
      out = addDays(a, sign * n * (unit === "w" ? 7 : 1));
    else if (unit === "m" || unit === "y") {
      const months = sign * n * (unit === "y" ? 12 : 1);
      const total = a.y * 12 + (a.m - 1) + months;
      const y = Math.floor(total / 12);
      const m = (total % 12) + 1;
      const last = new Date(Date.UTC(y, m, 0)).getUTCDate();
      out = { y, m, d: Math.min(a.d, last) }; // 31 Jan + 1 month → 28/29 Feb
    } else {
      // business days: skip the chosen weekend
      const off = weekend === "fs" ? [5, 6] : [6, 0];
      out = a;
      let left = n;
      while (left > 0) {
        out = addDays(out, sign);
        if (!off.includes(new Date(toUtc(out)).getUTCDay())) left--;
      }
    }
    results = (
      <Stats
        items={[
          {
            label: c.result,
            value: dateLabel(locale, out),
            sub: dateLabel(locale, out, true).split(" · ")[1],
          },
          {
            label: c.between,
            value: formatNumber(locale, Math.abs(daysBetween(a, out))),
          },
        ]}
      />
    );
  }
  return (
    <Layout
      inputs={
        <>
          <TextField
            label={c.start}
            type="date"
            dir="ltr"
            value={start}
            onChange={(e) => setStart(e.target.value)}
          />
          <Segmented
            label={c.op}
            value={dir}
            onChange={setDir}
            options={[
              { value: "add", label: c.add },
              { value: "sub", label: c.sub },
            ]}
          />
          <Num label={c.amount} value={n} onChange={setN} max={100000} />
          <Choice
            label={c.unit}
            value={unit}
            onChange={setUnit}
            options={(["d", "w", "m", "y", "b"] as const).map((u) => ({
              value: u,
              label: c.units[u],
            }))}
          />
          {unit === "b" && (
            <Segmented
              label={c.weekend}
              value={weekend}
              onChange={setWeekend}
              options={[
                { value: "fs", label: c.friSat },
                { value: "ss", label: c.satSun },
              ]}
            />
          )}
        </>
      }
      results={results}
    />
  );
}

/* ================= Gold ================= */

export function GoldCalc() {
  const { t, locale } = useTool();
  const c = t.goldCalc;
  const [grams, setGrams] = useState<number | "">(10);
  const [karat, setKarat] = useState<"24" | "22" | "21" | "18">("21");
  const [quoted, setQuoted] = useState<"24" | "21">("21");
  const [price, setPrice] = useState<number | "">("");
  const [work, setWork] = useState<number | "">(0);
  const [taxPct, setTaxPct] = useState<number | "">(0);
  let results: ReactNode = <Empty text={c.needPrice} />;
  if (isNum(grams) && isNum(price) && price > 0) {
    const perGram = (price * +karat) / +quoted;
    const metal = perGram * grams;
    const making = (isNum(work) ? work : 0) * grams;
    const tax = (making * (isNum(taxPct) ? taxPct : 0)) / 100;
    results = (
      <Stats
        items={[
          { label: c.total, value: money(locale, metal + making + tax) },
          { label: c.metal, value: money(locale, metal) },
          {
            label: c.perGram,
            value: money(locale, perGram),
            sub: fill(c.karatN, { k: formatNumber(locale, +karat) }),
          },
          { label: c.making, value: money(locale, making + tax) },
          {
            label: c.pure,
            value: `${num(locale, (grams * +karat) / 24, 2)} g`,
            sub: c.pureSub,
          },
        ]}
      />
    );
  }
  const karats = ["24", "22", "21", "18"] as const;
  return (
    <Layout
      inputs={
        <>
          <Num
            label={c.grams}
            value={grams}
            onChange={setGrams}
            step={0.5}
            decimal
            unit="g"
          />
          <Segmented
            label={c.karat}
            value={karat}
            onChange={setKarat}
            options={karats.map((k) => ({
              value: k,
              label: formatNumber(locale, +k),
            }))}
          />
          <Segmented
            label={c.quotedFor}
            value={quoted}
            onChange={setQuoted}
            options={(["24", "21"] as const).map((k) => ({
              value: k,
              label: fill(c.karatN, { k: formatNumber(locale, +k) }),
            }))}
          />
          <Num
            label={c.price}
            value={price}
            onChange={setPrice}
            step={10}
            decimal
          />
          <Num
            label={c.work}
            value={work}
            onChange={setWork}
            step={5}
            decimal
          />
          <Num
            label={c.tax}
            value={taxPct}
            onChange={setTaxPct}
            max={30}
            decimal
            unit="%"
          />
          <Note>{c.hint}</Note>
        </>
      }
      results={results}
    />
  );
}

/* ================= Deposit / certificate returns ================= */

export function DepositCalc() {
  const { t, locale } = useTool();
  const c = t.depositCalc;
  const [amount, setAmount] = useState<number | "">(100000);
  const [rate, setRate] = useState<number | "">(20);
  const [years, setYears] = useState<number | "">(3);
  const [payout, setPayout] = useState<"m" | "q" | "y" | "end">("m");
  const [taxPct, setTaxPct] = useState<number | "">(0);
  let results: ReactNode = <Empty text={t.calc.enterValues} />;
  if (isNum(amount) && isNum(rate) && isNum(years) && years > 0) {
    const keep = 1 - (isNum(taxPct) ? taxPct : 0) / 100;
    if (payout === "end") {
      const final = amount * Math.pow(1 + rate / 100, years);
      const interest = (final - amount) * keep;
      results = (
        <Stats
          items={[
            { label: c.atEnd, value: money(locale, amount + interest) },
            { label: c.totalInterest, value: money(locale, interest) },
          ]}
        />
      );
    } else {
      const per = { m: 12, q: 4, y: 1 }[payout];
      const each = ((amount * rate) / 100 / per) * keep;
      results = (
        <Stats
          items={[
            { label: c.each[payout], value: money(locale, each) },
            {
              label: c.totalInterest,
              value: money(locale, each * per * years),
            },
            { label: c.back, value: money(locale, amount) },
          ]}
        />
      );
    }
  }
  return (
    <Layout
      inputs={
        <>
          <Num
            label={c.amount}
            value={amount}
            onChange={setAmount}
            step={1000}
            decimal
          />
          <Num
            label={c.rate}
            value={rate}
            onChange={setRate}
            max={100}
            step={0.25}
            decimal
            unit="%"
          />
          <Num
            label={c.years}
            value={years}
            onChange={setYears}
            max={30}
            decimal
          />
          <Choice
            label={c.payout}
            value={payout}
            onChange={setPayout}
            options={(["m", "q", "y", "end"] as const).map((p) => ({
              value: p,
              label: c.payouts[p],
            }))}
          />
          <Num
            label={c.tax}
            value={taxPct}
            onChange={setTaxPct}
            max={50}
            decimal
            unit="%"
          />
          <Note>{c.hint}</Note>
        </>
      }
      results={results}
    />
  );
}

/* ================= Zakat ================= */

export function ZakatCalc() {
  const { t, locale } = useTool();
  const c = t.zakat;
  const [gold, setGold] = useState<number | "">("");
  const [cash, setCash] = useState<number | "">(0);
  const [goldVal, setGoldVal] = useState<number | "">(0);
  const [trade, setTrade] = useState<number | "">(0);
  const [owed, setOwed] = useState<number | "">(0);
  const [debts, setDebts] = useState<number | "">(0);
  const v = (x: number | "") => (isNum(x) ? x : 0);
  let results: ReactNode = <Empty text={c.needGold} />;
  if (isNum(gold) && gold > 0) {
    const nisab = 85 * gold;
    const wealth = v(cash) + v(goldVal) + v(trade) + v(owed) - v(debts);
    results =
      wealth >= nisab ? (
        <Stats
          items={[
            { label: c.due, value: money(locale, wealth * 0.025) },
            { label: c.wealth, value: money(locale, wealth) },
            { label: c.nisab, value: money(locale, nisab) },
          ]}
        />
      ) : (
        <div className="space-y-3">
          <AlertBox
            kind="success"
            title={c.below}
            message={fill(c.belowMsg, { n: money(locale, nisab) })}
          />
          <Stats items={[{ label: c.wealth, value: money(locale, wealth) }]} />
        </div>
      );
  }
  return (
    <Layout
      inputs={
        <>
          <Num
            label={c.goldPrice}
            value={gold}
            onChange={setGold}
            step={10}
            decimal
          />
          <Num
            label={c.cash}
            value={cash}
            onChange={setCash}
            step={1000}
            decimal
          />
          <Num
            label={c.goldValue}
            value={goldVal}
            onChange={setGoldVal}
            step={1000}
            decimal
          />
          <Num
            label={c.trade}
            value={trade}
            onChange={setTrade}
            step={1000}
            decimal
          />
          <Num
            label={c.owed}
            value={owed}
            onChange={setOwed}
            step={1000}
            decimal
          />
          <Num
            label={c.debts}
            value={debts}
            onChange={setDebts}
            step={1000}
            decimal
          />
          <Note>{c.hint}</Note>
        </>
      }
      results={results}
    />
  );
}

/* ================= Pregnancy ================= */

export function PregnancyCalc() {
  const { t, locale } = useTool();
  const c = t.pregnancy;
  const today = useToday();
  const [lmp, setLmp] = useState("");
  const [cycle, setCycle] = useState<number | "">(28);
  const a = parseDate(lmp);
  const now = parseDate(today);
  let results: ReactNode = <Empty text={c.empty} />;
  if (a && now && isNum(cycle)) {
    const due = addDays(a, 280 + (cycle - 28));
    const along = daysBetween(a, now) - (cycle - 28);
    if (along < 0 || along > 300)
      results = <AlertBox kind="warn" title={c.checkDate} />;
    else {
      const w = Math.floor(along / 7);
      // ACOG: 1st to 13w6d, 2nd from 14w0d to 27w6d, 3rd from 28w0d
      const tri = w < 14 ? c.tri1 : w < 28 ? c.tri2 : c.tri3;
      results = (
        <div className="space-y-3">
          <Stats
            items={[
              { label: c.due, value: dateLabel(locale, due) },
              {
                label: c.now,
                value: fill(c.wd, {
                  w: formatNumber(locale, w),
                  d: formatNumber(locale, along % 7),
                }),
                sub: tri,
              },
              {
                label: c.left,
                value: formatNumber(locale, Math.max(0, daysBetween(now, due))),
              },
              {
                label: c.conception,
                value: dateLabel(locale, addDays(a, 14 + (cycle - 28))),
              },
            ]}
          />
          <Note>{c.disclaimer}</Note>
        </div>
      );
    }
  }
  return (
    <Layout
      inputs={
        <>
          <TextField
            label={c.lmp}
            type="date"
            dir="ltr"
            max={today || undefined}
            value={lmp}
            onChange={(e) => setLmp(e.target.value)}
          />
          <Num
            label={c.cycle}
            value={cycle}
            onChange={setCycle}
            min={21}
            max={45}
          />
        </>
      }
      results={results}
    />
  );
}

/* ================= Ovulation ================= */

export function OvulationCalc() {
  const { t, locale } = useTool();
  const c = t.ovulation;
  const [lmp, setLmp] = useState("");
  const [cycle, setCycle] = useState<number | "">(28);
  const a = parseDate(lmp);
  const short = (x: Ymd) =>
    new Intl.DateTimeFormat(intlLocale(locale), {
      day: "numeric",
      month: "long",
      timeZone: "UTC",
    }).format(toUtc(x));
  let results: ReactNode = <Empty text={c.empty} />;
  if (a && isNum(cycle) && cycle >= 21) {
    const rows = [0, 1, 2].map((k) => {
      const start = addDays(a, k * cycle);
      const ov = addDays(start, cycle - 14);
      return {
        ov,
        from: addDays(ov, -5),
        to: addDays(ov, 1),
        next: addDays(start, cycle),
      };
    });
    results = (
      <div className="space-y-3">
        <Stats
          items={[
            { label: c.ovulation, value: dateLabel(locale, rows[0].ov) },
            {
              label: c.window,
              value: `${short(rows[0].from)} – ${short(rows[0].to)}`,
            },
            { label: c.next, value: short(rows[0].next) },
          ]}
        />
        <table className="w-full overflow-hidden rounded-2xl border border-stone-200 bg-white text-sm">
          <thead className="bg-stone-50">
            <tr>
              <th className="p-2 text-start">{c.window}</th>
              <th className="p-2 text-start">{c.ovulation}</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={iso(r.ov)} className="border-t border-stone-100">
                <td className="p-2">{`${short(r.from)} – ${short(r.to)}`}</td>
                <td className="p-2">{short(r.ov)}</td>
              </tr>
            ))}
          </tbody>
        </table>
        <Note>{c.disclaimer}</Note>
      </div>
    );
  }
  return (
    <Layout
      inputs={
        <>
          <TextField
            label={c.lmp}
            type="date"
            dir="ltr"
            value={lmp}
            onChange={(e) => setLmp(e.target.value)}
          />
          <Num
            label={c.cycle}
            value={cycle}
            onChange={setCycle}
            min={21}
            max={45}
          />
        </>
      }
      results={results}
    />
  );
}

/* ================= Calories ================= */

const ACTIVITY = {
  low: 1.2,
  light: 1.375,
  mid: 1.55,
  high: 1.725,
  max: 1.9,
} as const;

export function CaloriesCalc() {
  const { t, locale } = useTool();
  const c = t.calories;
  const [sex, setSex] = useState<"m" | "f">("m");
  const [age, setAge] = useState<number | "">(30);
  const [height, setHeight] = useState<number | "">(175);
  const [weight, setWeight] = useState<number | "">(75);
  const [act, setAct] = useState<keyof typeof ACTIVITY>("light");
  let results: ReactNode = <Empty text={t.calc.enterValues} />;
  if (
    isNum(age) &&
    isNum(height) &&
    isNum(weight) &&
    age >= 15 &&
    height > 100 &&
    weight > 30
  ) {
    // Mifflin-St Jeor
    const bmr =
      10 * weight + 6.25 * height - 5 * age + (sex === "m" ? 5 : -161);
    const tdee = bmr * ACTIVITY[act];
    const kcal = (x: number) =>
      `${formatNumber(locale, Math.round(x / 10) * 10)} kcal`;
    results = (
      <div className="space-y-3">
        <Stats
          items={[
            { label: c.maintain, value: kcal(tdee) },
            { label: c.lose, value: kcal(tdee - 250), sub: c.loseSub },
            { label: c.gain, value: kcal(tdee + 250), sub: c.gainSub },
            { label: c.bmr, value: kcal(bmr), sub: c.bmrSub },
          ]}
        />
        <Note>{c.disclaimer}</Note>
      </div>
    );
  }
  return (
    <Layout
      inputs={
        <>
          <Segmented
            label={c.sex}
            value={sex}
            onChange={setSex}
            options={[
              { value: "m", label: c.male },
              { value: "f", label: c.female },
            ]}
          />
          <Num label={c.age} value={age} onChange={setAge} min={15} max={100} />
          <Num
            label={c.height}
            value={height}
            onChange={setHeight}
            max={250}
            unit="cm"
          />
          <Num
            label={c.weight}
            value={weight}
            onChange={setWeight}
            max={300}
            decimal
            unit="kg"
          />
          <Choice
            label={c.activity}
            value={act}
            onChange={setAct}
            options={(Object.keys(ACTIVITY) as (keyof typeof ACTIVITY)[]).map(
              (k) => ({ value: k, label: c.levels[k] }),
            )}
          />
        </>
      }
      results={results}
    />
  );
}

/* ================= Water intake ================= */

export function WaterIntake() {
  const { t, locale } = useTool();
  const c = t.waterIntake;
  const [weight, setWeight] = useState<number | "">(70);
  const [exercise, setExercise] = useState<number | "">(30);
  const [hot, setHot] = useState(false);
  let results: ReactNode = <Empty text={t.calc.enterValues} />;
  if (isNum(weight) && weight > 20) {
    const liters =
      weight * 0.033 +
      (isNum(exercise) ? (exercise / 30) * 0.35 : 0) +
      (hot ? 0.5 : 0);
    results = (
      <div className="space-y-3">
        <Stats
          items={[
            { label: c.daily, value: `${num(locale, liters, 1)} L` },
            {
              label: c.cups,
              value: formatNumber(locale, Math.round(liters / 0.25)),
              sub: c.cupsSub,
            },
          ]}
        />
        <Note>{c.disclaimer}</Note>
      </div>
    );
  }
  return (
    <Layout
      inputs={
        <>
          <Num
            label={c.weight}
            value={weight}
            onChange={setWeight}
            max={300}
            decimal
            unit="kg"
          />
          <Num
            label={c.exercise}
            value={exercise}
            onChange={setExercise}
            max={600}
            step={15}
            unit="min"
          />
          <Toggle label={c.hot} checked={hot} onChange={setHot} />
        </>
      }
      results={results}
    />
  );
}
