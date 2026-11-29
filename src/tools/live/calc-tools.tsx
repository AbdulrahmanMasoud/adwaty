"use client";

import {
  useEffect,
  useRef,
  useState,
  useSyncExternalStore,
  type ComponentProps,
  type ReactNode,
} from "react";
import {
  ArrowLeftRight,
  Pause,
  Play,
  Plus,
  RotateCcw,
  Timer as TimerIcon,
  Trash2,
} from "lucide-react";
import { Choice, Segmented } from "@/components/ui/choice";
import { NumberField, TextField, Toggle } from "@/components/ui/fields";
import { AlertBox, useToast } from "@/components/ui/toast";
import { useTool } from "@/components/tools/tool-context";
import { fill, formatDecimal, formatNumber, intlLocale } from "@/i18n/format";
import { cn } from "@/lib/cn";

/* ================= shared pieces ================= */

const btn = (primary = false) =>
  cn(
    "inline-flex h-12 items-center justify-center gap-2 rounded-full px-5 font-bold transition disabled:opacity-50",
    primary
      ? "bg-coral text-white hover:brightness-105"
      : "border-2 border-stone-200 bg-white hover:border-ink",
  );

/** Round icon-only button. */
const iconBtn =
  "inline-flex size-12 shrink-0 items-center justify-center rounded-full border-2 border-stone-200 bg-white transition hover:border-ink disabled:opacity-50";

function Panel({
  children,
  className,
}: {
  children: ReactNode;
  className?: string;
}) {
  return (
    <div
      className={cn(
        "space-y-4 rounded-3xl border border-stone-200 bg-white p-5",
        className,
      )}
    >
      {children}
    </div>
  );
}

/** Inputs on one side, results on the other (stacked on phones). */
function Layout({
  inputs,
  results,
}: {
  inputs: ReactNode;
  results: ReactNode;
}) {
  return (
    <div className="mt-8 grid grid-cols-1 items-start gap-5 md:grid-cols-2">
      <Panel>{inputs}</Panel>
      <div aria-live="polite">{results}</div>
    </div>
  );
}

type Stat = { label: string; value: ReactNode; sub?: ReactNode };

/** Result tiles; the first one is the headline. */
function Stats({ items, cols = 2 }: { items: Stat[]; cols?: 2 | 3 }) {
  return (
    <dl
      className={cn("grid gap-3", cols === 3 ? "grid-cols-3" : "grid-cols-2")}
    >
      {items.map((s, i) => (
        <div
          key={s.label}
          className={cn(
            "flex flex-col-reverse rounded-2xl p-4",
            i === 0
              ? "col-span-full bg-coral text-white"
              : "border border-stone-200 bg-white",
          )}
        >
          <dt
            className={cn(
              "text-sm",
              i === 0 ? "text-white/85" : "text-stone-500",
            )}
          >
            {s.label}
            {s.sub && <span className="block text-xs opacity-80">{s.sub}</span>}
          </dt>
          <dd
            className={cn(
              "font-display font-black break-words",
              i === 0 ? "text-4xl" : "text-2xl",
            )}
          >
            {s.value}
          </dd>
        </div>
      ))}
    </dl>
  );
}

function Empty({ text }: { text: string }) {
  return (
    <div className="grid min-h-40 place-items-center rounded-3xl border-2 border-dashed border-stone-200 p-6 text-center text-stone-400">
      {text}
    </div>
  );
}

type NumProps = Omit<
  ComponentProps<typeof NumberField>,
  "incLabel" | "decLabel"
>;
function Num(props: NumProps) {
  const { ui } = useTool();
  return (
    <NumberField incLabel={ui.increase} decLabel={ui.decrease} {...props} />
  );
}

const isNum = (v: number | ""): v is number => v !== "" && Number.isFinite(v);

/* ---------- dates (calendar dates, no time zones) ---------- */

type Ymd = { y: number; m: number; d: number };

function parseDate(s: string): Ymd | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s);
  return m ? { y: +m[1], m: +m[2], d: +m[3] } : null;
}
const toUtc = (a: Ymd) => Date.UTC(a.y, a.m - 1, a.d);
const daysBetween = (a: Ymd, b: Ymd) =>
  Math.round((toUtc(b) - toUtc(a)) / 864e5);
const daysInMonth = (y: number, m: number) =>
  new Date(Date.UTC(y, m, 0)).getUTCDate();
const iso = (a: Ymd) =>
  `${a.y}-${String(a.m).padStart(2, "0")}-${String(a.d).padStart(2, "0")}`;

/** Calendar difference a → b (a <= b) in years, months and days. */
function ymdDiff(a: Ymd, b: Ymd) {
  let y = b.y - a.y;
  let m = b.m - a.m;
  let d = b.d - a.d;
  if (d < 0) {
    m--;
    const pm = b.m === 1 ? 12 : b.m - 1;
    d += daysInMonth(b.m === 1 ? b.y - 1 : b.y, pm);
  }
  if (m < 0) {
    y--;
    m += 12;
  }
  return { y, m, d };
}

/** Today's date on the visitor's device; empty while prerendering. */
function useToday() {
  return useSyncExternalStore(
    subscribeDay,
    () => {
      const n = new Date();
      return iso({ y: n.getFullYear(), m: n.getMonth() + 1, d: n.getDate() });
    },
    () => "",
  );
}
function subscribeDay(cb: () => void) {
  const id = setInterval(cb, 60_000);
  return () => clearInterval(id);
}

/** Inputs that start from "today" once it's known on the client. */
function useDateState(initial: "today" | string) {
  const today = useToday();
  const [value, setValue] = useState<string | null>(null);
  return [value ?? (initial === "today" ? today : initial), setValue] as const;
}

/* ================= Age ================= */

export function AgeCalc() {
  const { t, locale } = useTool();
  const c = t.calc;
  const [birth, setBirth] = useState("");
  const [asOf, setAsOf] = useDateState("today");
  const a = parseDate(birth);
  const b = parseDate(asOf);
  const n = (v: number) => formatNumber(locale, v);

  let results: ReactNode = <Empty text={t.age.empty} />;
  if (a && b && toUtc(a) > toUtc(b))
    results = <AlertBox kind="warn" title={t.age.future} />;
  else if (a && b) {
    const diff = ymdDiff(a, b);
    const total = daysBetween(a, b);
    // next birthday; 29 Feb falls on 28 Feb in common years
    const bday = (y: number) => ({
      y,
      m: a.m,
      d: Math.min(a.d, daysInMonth(y, a.m)),
    });
    let next = bday(b.y);
    if (toUtc(next) < toUtc(b)) next = bday(b.y + 1);
    const until = daysBetween(b, next);
    const weekday = new Intl.DateTimeFormat(intlLocale(locale), {
      weekday: "long",
      timeZone: "UTC",
    }).format(toUtc(a));
    results = (
      <Stats
        items={[
          {
            label: t.age.age,
            value: fill(c.ymd, {
              y: n(diff.y),
              m: n(diff.m),
              d: n(diff.d),
            }),
          },
          { label: c.totalMonths, value: n(diff.y * 12 + diff.m) },
          { label: c.totalWeeks, value: n(Math.floor(total / 7)) },
          { label: c.totalDays, value: n(total) },
          {
            label: t.age.nextBirthday,
            value:
              until === 0 ? t.age.today : fill(t.age.inDays, { n: n(until) }),
          },
          { label: t.age.bornOn, value: weekday },
        ]}
      />
    );
  }

  return (
    <Layout
      inputs={
        <>
          <TextField
            label={t.age.birth}
            type="date"
            dir="ltr"
            max={asOf || undefined}
            value={birth}
            onChange={(e) => setBirth(e.target.value)}
          />
          <TextField
            label={t.age.asOf}
            type="date"
            dir="ltr"
            value={asOf}
            onChange={(e) => setAsOf(e.target.value)}
          />
        </>
      }
      results={results}
    />
  );
}

/* ================= Days between dates ================= */

export function DateDiff() {
  const { t, locale } = useTool();
  const c = t.calc;
  const [from, setFrom] = useDateState("today");
  const [to, setTo] = useState("");
  const [inclusive, setInclusive] = useState(false);
  const [weekend, setWeekend] = useState<"fri-sat" | "sat-sun" | "fri">(
    "fri-sat",
  );
  const n = (v: number) => formatNumber(locale, v);
  const a0 = parseDate(from);
  const b0 = parseDate(to);

  let results: ReactNode = <Empty text={t.dateDiff.empty} />;
  if (a0 && b0) {
    const swapped = toUtc(a0) > toUtc(b0);
    const [a, b] = swapped ? [b0, a0] : [a0, b0];
    const total = daysBetween(a, b) + (inclusive ? 1 : 0);
    const off = { "fri-sat": [5, 6], "sat-sun": [6, 0], fri: [5] }[weekend];
    let work = 0;
    const start = toUtc(a);
    for (let i = 0; i < total; i++)
      if (!off.includes(new Date(start + i * 864e5).getUTCDay())) work++;
    const diff = ymdDiff(a, b);
    results = (
      <>
        <Stats
          items={[
            {
              label: c.totalDays,
              value: n(total),
              sub: swapped ? t.dateDiff.swapped : undefined,
            },
            {
              label: c.weeks,
              value: fill(t.dateDiff.weeksDays, {
                w: n(Math.floor(total / 7)),
                d: n(total % 7),
              }),
            },
            {
              label: t.dateDiff.calendar,
              value: fill(c.ymd, {
                y: n(diff.y),
                m: n(diff.m),
                d: n(diff.d),
              }),
            },
            { label: t.dateDiff.workdays, value: n(work) },
            { label: c.totalHours, value: n(total * 24) },
          ]}
        />
      </>
    );
  }

  return (
    <Layout
      inputs={
        <>
          <TextField
            label={t.dateDiff.from}
            type="date"
            dir="ltr"
            value={from}
            onChange={(e) => setFrom(e.target.value)}
          />
          <TextField
            label={t.dateDiff.to}
            type="date"
            dir="ltr"
            value={to}
            onChange={(e) => setTo(e.target.value)}
          />
          <Toggle
            label={t.dateDiff.inclusive}
            checked={inclusive}
            onChange={setInclusive}
          />
          <Choice
            label={t.dateDiff.weekend}
            value={weekend}
            onChange={setWeekend}
            options={[
              { value: "fri-sat", label: t.dateDiff.friSat },
              { value: "sat-sun", label: t.dateDiff.satSun },
              { value: "fri", label: t.dateDiff.friOnly },
            ]}
          />
        </>
      }
      results={results}
    />
  );
}

/* ================= Percentage ================= */

export function PercentCalc() {
  const { t, locale } = useTool();
  const p = t.percent;
  const [a1, setA1] = useState<number | "">(15);
  const [b1, setB1] = useState<number | "">(200);
  const [a2, setA2] = useState<number | "">(30);
  const [b2, setB2] = useState<number | "">(120);
  const [a3, setA3] = useState<number | "">(80);
  const [b3, setB3] = useState<number | "">(100);
  const f = (v: number) => formatDecimal(locale, v, 2);

  const row = (
    title: string,
    inputs: ReactNode,
    value: number | null,
    suffix = "",
  ) => (
    <Panel>
      <p className="font-display font-black">{title}</p>
      <div className="grid grid-cols-2 gap-3">{inputs}</div>
      <p className="rounded-2xl bg-cream px-4 py-3 text-center font-display text-2xl font-black">
        {value === null || !Number.isFinite(value)
          ? "—"
          : `${f(value)}${suffix}`}
      </p>
    </Panel>
  );

  return (
    <div className="mt-8 grid grid-cols-1 items-start gap-5 md:grid-cols-3">
      {row(
        p.ofTitle,
        <>
          <Num
            label={p.percent}
            value={a1}
            onChange={setA1}
            min={-1e12}
            decimal
            unit="%"
          />
          <Num
            label={p.ofNumber}
            value={b1}
            onChange={setB1}
            min={-1e12}
            decimal
          />
        </>,
        isNum(a1) && isNum(b1) ? (a1 / 100) * b1 : null,
      )}
      {row(
        p.whatTitle,
        <>
          <Num
            label={p.value}
            value={a2}
            onChange={setA2}
            min={-1e12}
            decimal
          />
          <Num
            label={p.ofTotal}
            value={b2}
            onChange={setB2}
            min={-1e12}
            decimal
          />
        </>,
        isNum(a2) && isNum(b2) && b2 !== 0 ? (a2 / b2) * 100 : null,
        "%",
      )}
      {row(
        p.changeTitle,
        <>
          <Num label={p.from} value={a3} onChange={setA3} min={-1e12} decimal />
          <Num label={p.to} value={b3} onChange={setB3} min={-1e12} decimal />
        </>,
        isNum(a3) && isNum(b3) && a3 !== 0
          ? ((b3 - a3) / Math.abs(a3)) * 100
          : null,
        "%",
      )}
    </div>
  );
}

/* ================= Discount ================= */

export function DiscountCalc() {
  const { t, locale } = useTool();
  const d = t.discount;
  const [price, setPrice] = useState<number | "">(1000);
  const [pct, setPct] = useState<number | "">(25);
  const [extra, setExtra] = useState<number | "">("");
  const f = (v: number) => formatDecimal(locale, v, 2);

  let results: ReactNode = <Empty text={t.calc.enterValues} />;
  if (isNum(price) && isNum(pct)) {
    const first = price * (1 - pct / 100);
    const final = isNum(extra) ? first * (1 - extra / 100) : first;
    const saved = price - final;
    results = (
      <Stats
        items={[
          { label: d.final, value: f(final) },
          { label: d.saved, value: f(saved) },
          {
            label: d.effective,
            value: `${f(price ? (saved / price) * 100 : 0)}%`,
            sub: isNum(extra) ? d.effectiveNote : undefined,
          },
        ]}
      />
    );
  }

  return (
    <Layout
      inputs={
        <>
          <Num label={d.price} value={price} onChange={setPrice} decimal />
          <Num
            label={d.percent}
            value={pct}
            onChange={setPct}
            max={100}
            decimal
            unit="%"
          />
          <Num
            label={d.extra}
            value={extra}
            onChange={setExtra}
            max={100}
            decimal
            unit="%"
            placeholder="0"
          />
        </>
      }
      results={results}
    />
  );
}

/* ================= VAT ================= */

export function VatCalc() {
  const { t, locale } = useTool();
  const v = t.vat;
  const [amount, setAmount] = useState<number | "">(1000);
  const [preset, setPreset] = useState<"14" | "15" | "5" | "custom">("14");
  const [custom, setCustom] = useState<number | "">(10);
  const [mode, setMode] = useState<"add" | "remove">("add");
  const rate = preset === "custom" ? custom : Number(preset);
  const f = (x: number) => formatDecimal(locale, x, 2);

  let results: ReactNode = <Empty text={t.calc.enterValues} />;
  if (isNum(amount) && isNum(rate)) {
    const net = mode === "add" ? amount : amount / (1 + rate / 100);
    const tax = net * (rate / 100);
    results = (
      <Stats
        items={[
          {
            label: mode === "add" ? v.total : v.net,
            value: f(mode === "add" ? net + tax : net),
          },
          {
            label: v.tax,
            value: f(tax),
            sub: `${formatDecimal(locale, rate)}%`,
          },
          {
            label: mode === "add" ? v.net : v.total,
            value: f(mode === "add" ? net : net + tax),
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
            label={v.mode}
            value={mode}
            onChange={setMode}
            options={[
              { value: "add", label: v.add },
              { value: "remove", label: v.remove },
            ]}
          />
          <Num
            label={mode === "add" ? v.amountNet : v.amountGross}
            value={amount}
            onChange={setAmount}
            decimal
          />
          <Choice
            label={v.rate}
            value={preset}
            onChange={setPreset}
            options={[
              { value: "14", label: v.egypt },
              { value: "15", label: v.saudi },
              { value: "5", label: v.uae },
              { value: "custom", label: v.custom },
            ]}
          />
          {preset === "custom" && (
            <Num
              label={v.customRate}
              value={custom}
              onChange={setCustom}
              max={100}
              decimal
              unit="%"
            />
          )}
        </>
      }
      results={results}
    />
  );
}

/* ================= Loan ================= */

export function LoanCalc() {
  const { t, locale } = useTool();
  const l = t.loan;
  const [amount, setAmount] = useState<number | "">(100000);
  const [rate, setRate] = useState<number | "">(18);
  const [years, setYears] = useState<number | "">(5);
  const [kind, setKind] = useState<"reducing" | "flat">("reducing");
  const f = (x: number) => formatDecimal(locale, x, 2);

  let results: ReactNode = <Empty text={t.calc.enterValues} />;
  if (isNum(amount) && isNum(rate) && isNum(years) && years > 0 && amount > 0) {
    const n = Math.round(years * 12);
    let monthly: number;
    if (kind === "flat") monthly = (amount + amount * (rate / 100) * years) / n;
    else {
      const r = rate / 100 / 12;
      monthly = r === 0 ? amount / n : (amount * r) / (1 - Math.pow(1 + r, -n));
    }
    const total = monthly * n;
    results = (
      <Stats
        items={[
          { label: l.monthly, value: f(monthly) },
          { label: l.interest, value: f(total - amount) },
          { label: l.total, value: f(total) },
          { label: l.months, value: formatNumber(locale, n) },
        ]}
      />
    );
  }

  return (
    <Layout
      inputs={
        <>
          <Num
            label={l.amount}
            value={amount}
            onChange={setAmount}
            step={1000}
            decimal
          />
          <Num
            label={l.rate}
            value={rate}
            onChange={setRate}
            max={100}
            decimal
            unit="%"
          />
          <Num
            label={l.years}
            value={years}
            onChange={setYears}
            max={50}
            decimal
          />
          <Segmented
            label={l.kind}
            value={kind}
            onChange={setKind}
            options={[
              { value: "reducing", label: l.reducing },
              { value: "flat", label: l.flat },
            ]}
          />
          <p className="text-sm text-stone-500">
            {kind === "flat" ? l.flatNote : l.reducingNote}
          </p>
        </>
      }
      results={results}
    />
  );
}

/* ================= BMI ================= */

export function BmiCalc() {
  const { t, locale } = useTool();
  const b = t.bmi;
  const [weight, setWeight] = useState<number | "">(75);
  const [height, setHeight] = useState<number | "">(175);
  const f = (x: number, d = 1) => formatDecimal(locale, x, d);

  let results: ReactNode = <Empty text={t.calc.enterValues} />;
  if (isNum(weight) && isNum(height) && weight > 0 && height > 50) {
    const h = height / 100;
    const bmi = weight / (h * h);
    const [label, color] =
      bmi < 18.5
        ? [b.under, "bg-sky-500"]
        : bmi < 25
          ? [b.normal, "bg-teal-500"]
          : bmi < 30
            ? [b.over, "bg-amber-400"]
            : [b.obese, "bg-red-500"];
    // marker position across 15–40
    const pos = Math.min(100, Math.max(0, ((bmi - 15) / 25) * 100));
    results = (
      <div className="space-y-3">
        <Stats
          items={[
            { label: b.yourBmi, value: f(bmi), sub: label },
            {
              label: b.healthy,
              value: `${f(18.5 * h * h, 0)}–${f(24.9 * h * h, 0)}`,
              sub: b.kg,
            },
          ]}
        />
        <Panel>
          <div className="relative h-3 rounded-full bg-[linear-gradient(to_right,#0ea5e9_0%,#0ea5e9_14%,#14b8a6_14%,#14b8a6_40%,#fbbf24_40%,#fbbf24_60%,#ef4444_60%)] rtl:rotate-180">
            <span
              className={cn(
                "absolute top-1/2 size-5 -translate-x-1/2 -translate-y-1/2 rounded-full border-4 border-white shadow",
                color,
              )}
              style={{ left: `${pos}%` }}
            />
          </div>
          <p className="text-sm text-stone-500">{b.note}</p>
        </Panel>
      </div>
    );
  }

  return (
    <Layout
      inputs={
        <>
          <Num
            label={b.weight}
            value={weight}
            onChange={setWeight}
            max={400}
            decimal
            unit={b.kg}
          />
          <Num
            label={b.height}
            value={height}
            onChange={setHeight}
            max={260}
            decimal
            unit={b.cm}
          />
        </>
      }
      results={results}
    />
  );
}

/* ================= Units ================= */

type UnitDef = Record<string, number>;
const UNITS: Record<string, UnitDef> = {
  length: {
    mm: 0.001,
    cm: 0.01,
    m: 1,
    km: 1000,
    in: 0.0254,
    ft: 0.3048,
    yd: 0.9144,
    mi: 1609.344,
  },
  weight: {
    mg: 1e-6,
    g: 0.001,
    kg: 1,
    t: 1000,
    oz: 0.028349523125,
    lb: 0.45359237,
  },
  area: {
    cm2: 1e-4,
    m2: 1,
    km2: 1e6,
    ha: 1e4,
    feddan: 4200.83,
    qirat: 4200.83 / 24,
    sqft: 0.09290304,
    acre: 4046.8564224,
  },
  volume: { ml: 0.001, l: 1, m3: 1000, gal: 3.785411784, cup: 0.2365882365 },
  speed: { kmh: 1 / 3.6, ms: 1, mph: 0.44704, knot: 1852 / 3600 },
  temperature: { c: 1, f: 1, k: 1 },
};
type Group = keyof typeof UNITS;

function convertTemp(v: number, from: string, to: string) {
  const c = from === "c" ? v : from === "f" ? ((v - 32) * 5) / 9 : v - 273.15;
  return to === "c" ? c : to === "f" ? (c * 9) / 5 + 32 : c + 273.15;
}

export function UnitConverter() {
  const { t, locale } = useTool();
  const u = t.units;
  const [group, setGroup] = useState<Group>("length");
  const [from, setFrom] = useState("m");
  const [to, setTo] = useState("ft");
  const [value, setValue] = useState<number | "">(1);
  const defs = UNITS[group];
  const keys = Object.keys(defs);
  const name = (k: string) => (u.u as Record<string, string>)[k] ?? k;
  const opts = keys.map((k) => ({ value: k, label: name(k) }));
  const conv = (v: number, a: string, b: string) =>
    group === "temperature" ? convertTemp(v, a, b) : (v * defs[a]) / defs[b];

  const pickGroup = (g: Group) => {
    const k = Object.keys(UNITS[g]);
    setGroup(g);
    setFrom(k[0]);
    setTo(k[1]);
  };

  return (
    <div className="mt-8 space-y-5">
      <Panel>
        <Choice
          label={u.kind}
          value={group}
          onChange={pickGroup}
          options={(Object.keys(UNITS) as Group[]).map((g) => ({
            value: g,
            label: (u.groups as Record<string, string>)[g],
          }))}
        />
        <div className="grid grid-cols-1 items-end gap-3 sm:grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)]">
          <div className="space-y-3">
            <Num
              label={u.value}
              value={value}
              onChange={setValue}
              min={-1e15}
              decimal
            />
            <Choice
              label={u.from}
              value={from}
              onChange={setFrom}
              options={opts}
            />
          </div>
          <button
            type="button"
            className={iconBtn}
            aria-label={t.calc.swap}
            onClick={() => {
              setFrom(to);
              setTo(from);
            }}
          >
            <ArrowLeftRight className="size-5" aria-hidden="true" />
          </button>
          <div className="space-y-3">
            <div>
              <p className="fld-label">{t.calc.result}</p>
              <output
                className="fld flex items-center font-display text-xl font-black"
                dir="ltr"
              >
                {isNum(value)
                  ? formatDecimal(locale, conv(value, from, to), 6)
                  : "—"}
              </output>
            </div>
            <Choice label={u.to} value={to} onChange={setTo} options={opts} />
          </div>
        </div>
      </Panel>
      {isNum(value) && (
        <Panel>
          <p className="font-display font-black">
            {fill(u.allTitle, {
              v: formatDecimal(locale, value, 6),
              u: name(from),
            })}
          </p>
          <ul className="grid gap-2 sm:grid-cols-2">
            {keys
              .filter((k) => k !== from)
              .map((k) => (
                <li
                  key={k}
                  className="flex justify-between gap-3 rounded-xl bg-cream px-4 py-2"
                >
                  <span className="text-stone-600">{name(k)}</span>
                  <bdi className="font-bold">
                    {formatDecimal(locale, conv(value, from, k), 6)}
                  </bdi>
                </li>
              ))}
          </ul>
        </Panel>
      )}
    </div>
  );
}

/* ================= GPA ================= */

const GRADES: [string, number][] = [
  ["A+", 4],
  ["A", 4],
  ["A-", 3.7],
  ["B+", 3.3],
  ["B", 3],
  ["B-", 2.7],
  ["C+", 2.3],
  ["C", 2],
  ["C-", 1.7],
  ["D+", 1.3],
  ["D", 1],
  ["F", 0],
];
type Course = { id: number; hours: number | ""; grade: string };

export function GpaCalc() {
  const { t, locale } = useTool();
  const g = t.gpa;
  const nextId = useRef(4);
  const [courses, setCourses] = useState<Course[]>([
    { id: 1, hours: 3, grade: "A" },
    { id: 2, hours: 3, grade: "B+" },
    { id: 3, hours: 2, grade: "B" },
  ]);
  const [prevGpa, setPrevGpa] = useState<number | "">("");
  const [prevHours, setPrevHours] = useState<number | "">("");
  const points = Object.fromEntries(GRADES);

  const valid = courses.filter((c) => isNum(c.hours) && c.hours > 0);
  const hours = valid.reduce((s, c) => s + (c.hours as number), 0);
  const quality = valid.reduce(
    (s, c) => s + (c.hours as number) * points[c.grade],
    0,
  );
  const term = hours ? quality / hours : 0;
  const hasPrev = isNum(prevGpa) && isNum(prevHours) && prevHours > 0;
  const cumHours = hours + (hasPrev ? (prevHours as number) : 0);
  const cum = cumHours
    ? (quality + (hasPrev ? (prevGpa as number) * (prevHours as number) : 0)) /
      cumHours
    : 0;
  const f = (x: number) =>
    formatNumber(locale, x, {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    });
  const update = (id: number, patch: Partial<Course>) =>
    setCourses((cs) => cs.map((c) => (c.id === id ? { ...c, ...patch } : c)));

  return (
    <Layout
      inputs={
        <>
          <ul className="space-y-3">
            {courses.map((c, i) => (
              <li
                key={c.id}
                className="grid grid-cols-[minmax(0,1fr)_minmax(0,1fr)_auto] items-end gap-2"
              >
                <Num
                  label={fill(g.hours, { n: formatNumber(locale, i + 1) })}
                  value={c.hours}
                  onChange={(v) => update(c.id, { hours: v })}
                  max={12}
                />
                <Choice
                  label={g.grade}
                  value={c.grade}
                  onChange={(v) => update(c.id, { grade: v })}
                  options={GRADES.map(([k, p]) => ({
                    value: k,
                    label: `\u2066${k} · ${p.toFixed(1)}\u2069`,
                  }))}
                />
                <button
                  type="button"
                  className={iconBtn}
                  aria-label={t.common.remove}
                  disabled={courses.length === 1}
                  onClick={() =>
                    setCourses((cs) => cs.filter((x) => x.id !== c.id))
                  }
                >
                  <Trash2 className="size-4" aria-hidden="true" />
                </button>
              </li>
            ))}
          </ul>
          <button
            type="button"
            className={btn()}
            onClick={() =>
              setCourses((cs) => [
                ...cs,
                { id: nextId.current++, hours: 3, grade: "A" },
              ])
            }
          >
            <Plus className="size-4" aria-hidden="true" /> {g.add}
          </button>
          <div className="border-t border-stone-100 pt-4">
            <p className="mb-3 font-display font-black">{g.previous}</p>
            <div className="grid grid-cols-2 gap-3">
              <Num
                label={g.prevGpa}
                value={prevGpa}
                onChange={setPrevGpa}
                max={4}
                decimal
                step={0.1}
                placeholder="0"
              />
              <Num
                label={g.prevHours}
                value={prevHours}
                onChange={setPrevHours}
                max={400}
                placeholder="0"
              />
            </div>
          </div>
        </>
      }
      results={
        hours ? (
          <Stats
            items={[
              {
                label: hasPrev ? g.cumulative : g.term,
                value: f(hasPrev ? cum : term),
                sub: g.scale,
              },
              ...(hasPrev ? [{ label: g.term, value: f(term) }] : []),
              { label: g.totalHours, value: formatNumber(locale, cumHours) },
            ]}
          />
        ) : (
          <Empty text={t.calc.enterValues} />
        )
      }
    />
  );
}

/* ================= Timer & stopwatch ================= */

function beep() {
  try {
    const Ctx =
      window.AudioContext ??
      (window as unknown as { webkitAudioContext: typeof AudioContext })
        .webkitAudioContext;
    const ctx = new Ctx();
    [0, 0.35, 0.7].forEach((at) => {
      const o = ctx.createOscillator();
      const gain = ctx.createGain();
      o.frequency.value = 880;
      gain.gain.setValueAtTime(0.25, ctx.currentTime + at);
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + at + 0.3);
      o.connect(gain).connect(ctx.destination);
      o.start(ctx.currentTime + at);
      o.stop(ctx.currentTime + at + 0.3);
    });
    setTimeout(() => ctx.close(), 1500);
  } catch {
    /* no audio: the toast still shows */
  }
}

const clock = (ms: number, centis = false) => {
  const total = Math.max(0, ms);
  const h = Math.floor(total / 3_600_000);
  const m = Math.floor((total % 3_600_000) / 60_000);
  const s = Math.floor((total % 60_000) / 1000);
  const p = (n: number) => String(n).padStart(2, "0");
  const base = `${h ? `${p(h)}:` : ""}${p(m)}:${p(s)}`;
  return centis ? `${base}.${p(Math.floor((total % 1000) / 10))}` : base;
};

/** Current time, refreshed every `ms` while `on`. Elapsed time is always computed from it, so it never drifts. */
function useNow(on: boolean, ms: number) {
  const [now, setNow] = useState(0);
  useEffect(() => {
    if (!on) return;
    const tick = () => setNow(Date.now());
    const first = setTimeout(tick, 0);
    const id = setInterval(tick, ms);
    return () => {
      clearTimeout(first);
      clearInterval(id);
    };
  }, [on, ms]);
  return now;
}

export function TimerTool() {
  const { t } = useTool();
  const [mode, setMode] = useState<"timer" | "stopwatch">("timer");
  return (
    <div className="mt-8 space-y-5">
      <Segmented
        label=""
        value={mode}
        onChange={setMode}
        options={[
          { value: "timer", label: t.timer.timer },
          { value: "stopwatch", label: t.timer.stopwatch },
        ]}
      />
      {mode === "timer" ? <Countdown /> : <Stopwatch />}
    </div>
  );
}

function Countdown() {
  const { t } = useTool();
  const toast = useToast();
  const [min, setMin] = useState<number | "">(5);
  const [sec, setSec] = useState<number | "">(0);
  // a run: when it ends, and how much was left when it (re)started
  const [run, setRun] = useState<{ endsAt: number; left: number } | null>(null);
  const [paused, setPaused] = useState<number | null>(null); // ms left while paused
  const now = useNow(run !== null, 200);

  const duration =
    ((isNum(min) ? min : 0) * 60 + (isNum(sec) ? sec : 0)) * 1000;
  const remaining = run
    ? Math.min(
        run.left,
        Math.max(0, run.endsAt - (now || run.endsAt - run.left)),
      )
    : (paused ?? duration);
  const active = run !== null || paused !== null;

  useEffect(() => {
    if (!run) return;
    const id = setTimeout(
      () => {
        setRun(null);
        setPaused(null);
        beep();
        toast({
          kind: "success",
          title: t.timer.done,
          message: t.timer.doneMsg,
        });
      },
      Math.max(0, run.endsAt - Date.now()),
    );
    return () => clearTimeout(id);
  }, [run, t, toast]);

  const pct = duration
    ? Math.min(100, Math.max(0, (1 - remaining / duration) * 100))
    : 0;

  return (
    <Panel className="text-center">
      <output
        dir="ltr"
        className="block font-mono text-6xl font-black tabular-nums sm:text-7xl"
      >
        {clock(Math.ceil(remaining / 1000) * 1000)}
      </output>
      <div className="mx-auto h-2 max-w-md overflow-hidden rounded-full bg-stone-100">
        <div
          className="h-full rounded-full bg-coral transition-[width]"
          style={{ width: `${pct}%` }}
        />
      </div>
      {!active && (
        <div className="mx-auto grid max-w-sm grid-cols-2 gap-3 text-start">
          <Num
            label={t.timer.minutes}
            value={min}
            onChange={setMin}
            max={999}
          />
          <Num label={t.timer.seconds} value={sec} onChange={setSec} max={59} />
        </div>
      )}
      <div className="flex flex-wrap justify-center gap-2">
        {run ? (
          <button
            type="button"
            className={btn(true)}
            onClick={() => {
              setPaused(Math.max(0, run.endsAt - Date.now()));
              setRun(null);
            }}
          >
            <Pause className="size-4" aria-hidden="true" /> {t.timer.pause}
          </button>
        ) : (
          <button
            type="button"
            className={btn(true)}
            disabled={remaining <= 0}
            onClick={() => {
              setRun({ endsAt: Date.now() + remaining, left: remaining });
              setPaused(null);
            }}
          >
            <Play className="size-4" aria-hidden="true" />{" "}
            {paused !== null ? t.timer.resume : t.timer.start}
          </button>
        )}
        <button
          type="button"
          className={btn()}
          disabled={!active}
          onClick={() => {
            setRun(null);
            setPaused(null);
          }}
        >
          <RotateCcw className="size-4" aria-hidden="true" /> {t.calc.reset}
        </button>
      </div>
      <p className="text-sm text-stone-500">{t.timer.soundNote}</p>
    </Panel>
  );
}

function Stopwatch() {
  const { t, locale } = useTool();
  const [startedAt, setStartedAt] = useState<number | null>(null);
  const [base, setBase] = useState(0); // ms accumulated before the current run
  const [laps, setLaps] = useState<number[]>([]);
  const now = useNow(startedAt !== null, 50);
  const elapsed =
    base + (startedAt !== null ? Math.max(0, now - startedAt) : 0);
  const running = startedAt !== null;

  return (
    <Panel className="text-center">
      <output
        dir="ltr"
        className="block font-mono text-6xl font-black tabular-nums sm:text-7xl"
      >
        {clock(elapsed, true)}
      </output>
      <div className="flex flex-wrap justify-center gap-2">
        {running ? (
          <button
            type="button"
            className={btn(true)}
            onClick={() => {
              setBase(base + Date.now() - startedAt);
              setStartedAt(null);
            }}
          >
            <Pause className="size-4" aria-hidden="true" /> {t.timer.pause}
          </button>
        ) : (
          <button
            type="button"
            className={btn(true)}
            onClick={() => setStartedAt(Date.now())}
          >
            <Play className="size-4" aria-hidden="true" />{" "}
            {elapsed ? t.timer.resume : t.timer.start}
          </button>
        )}
        <button
          type="button"
          className={btn()}
          disabled={!running}
          onClick={() =>
            startedAt !== null &&
            setLaps((l) => [base + Date.now() - startedAt, ...l])
          }
        >
          <TimerIcon className="size-4" aria-hidden="true" /> {t.timer.lap}
        </button>
        <button
          type="button"
          className={btn()}
          disabled={!elapsed}
          onClick={() => {
            setStartedAt(null);
            setBase(0);
            setLaps([]);
          }}
        >
          <RotateCcw className="size-4" aria-hidden="true" /> {t.calc.reset}
        </button>
      </div>
      {laps.length > 0 && (
        <ol className="mx-auto max-w-sm divide-y divide-stone-100 text-start">
          {laps.map((lap, i) => (
            <li key={laps.length - i} className="flex justify-between py-2">
              <span className="text-stone-500">
                {fill(t.timer.lapN, {
                  n: formatNumber(locale, laps.length - i),
                })}
              </span>
              <span dir="ltr" className="font-mono font-bold">
                {clock(lap - (laps[i + 1] ?? 0), true)}
              </span>
            </li>
          ))}
        </ol>
      )}
    </Panel>
  );
}
