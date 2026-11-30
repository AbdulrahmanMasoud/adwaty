"use client";

import { useMemo, useState, useSyncExternalStore } from "react";
import {
  ChevronLeft,
  ChevronRight,
  Dices,
  Plus,
  Shuffle,
  X,
} from "lucide-react";
import { Select, Segmented } from "@/components/ui/choice";
import { TextArea, TextField, Toggle } from "@/components/ui/fields";
import { AlertBox } from "@/components/ui/toast";
import { useTool } from "@/components/tools/tool-context";
import { fill, formatDecimal, formatNumber, intlLocale } from "@/i18n/format";
import { cn } from "@/lib/cn";
import { btn, CopyButton, iconBtn, Num, Panel } from "./shared";
import { CITIES, cityName, offsetAt } from "./cities";

/* ---------- unbiased random integers from the browser's crypto ---------- */

function randInt(min: number, max: number) {
  const range = max - min + 1;
  const limit = Math.floor(0x100000000 / range) * range;
  const buf = new Uint32Array(1);
  do crypto.getRandomValues(buf);
  while (buf[0] >= limit);
  return min + (buf[0] % range);
}

/* ================= Name picker ================= */

export function NamePicker() {
  const { t, locale } = useTool();
  const p = t.namePicker;
  const [text, setText] = useState(p.sample);
  const [count, setCount] = useState<number | "">(1);
  const [removeWinners, setRemoveWinners] = useState(true);
  const [winners, setWinners] = useState<string[]>([]);
  const [rolling, setRolling] = useState<string | null>(null);
  const names = useMemo(
    () =>
      text
        .split(/\n|،|,/)
        .map((s) => s.trim())
        .filter(Boolean),
    [text],
  );
  const draw = () => {
    const pool = [...names];
    const n = Math.min(count === "" ? 1 : count, pool.length);
    const picked: string[] = [];
    for (let i = 0; i < n; i++)
      picked.push(pool.splice(randInt(0, pool.length - 1), 1)[0]);
    // a short shuffle so it feels like a draw
    let k = 0;
    const id = setInterval(() => {
      setRolling(names[randInt(0, names.length - 1)]);
      if (++k > 14) {
        clearInterval(id);
        setRolling(null);
        setWinners(picked);
        if (removeWinners) setText(pool.join("\n"));
      }
    }, 70);
  };
  return (
    <div className="mt-8 grid grid-cols-1 items-start gap-5 md:grid-cols-2">
      <Panel>
        <TextArea
          label={fill(p.names, { n: formatNumber(locale, names.length) })}
          rows={10}
          dir="auto"
          value={text}
          onChange={(e) => setText(e.target.value)}
        />
        <Num
          label={p.count}
          value={count}
          onChange={setCount}
          min={1}
          max={Math.max(1, names.length)}
        />
        <Toggle
          label={p.remove}
          checked={removeWinners}
          onChange={setRemoveWinners}
        />
        <button
          type="button"
          className={cn(btn(true), "w-full")}
          disabled={names.length < 1 || !!rolling}
          onClick={draw}
        >
          <Shuffle className="size-5" aria-hidden="true" /> {p.draw}
        </button>
      </Panel>
      <Panel className="grid min-h-60 place-items-center text-center">
        <div aria-live="polite" className="space-y-3">
          {rolling ? (
            <p className="font-display text-4xl font-black text-stone-400">
              {rolling}
            </p>
          ) : winners.length ? (
            <>
              <p className="text-sm text-stone-500">
                {winners.length > 1 ? p.winners : p.winner}
              </p>
              {winners.map((w, i) => (
                <p
                  key={i}
                  className="rise font-display text-4xl font-black text-coral"
                >
                  {w}
                </p>
              ))}
            </>
          ) : (
            <p className="text-stone-400">{p.empty}</p>
          )}
        </div>
      </Panel>
    </div>
  );
}

/* ================= Random number ================= */

export function RandomNumber() {
  const { t, locale } = useTool();
  const r = t.randomNumber;
  const [min, setMin] = useState<number | "">(1);
  const [max, setMax] = useState<number | "">(100);
  const [count, setCount] = useState<number | "">(1);
  const [unique, setUnique] = useState(true);
  const [sorted, setSorted] = useState(false);
  const [out, setOut] = useState<number[]>([]);
  const [error, setError] = useState("");
  const roll = () => {
    if (min === "" || max === "" || count === "") return;
    const lo = Math.ceil(Math.min(min, max));
    const hi = Math.floor(Math.max(min, max));
    const n = Math.min(count, 10000);
    if (unique && n > hi - lo + 1) {
      setError(r.tooMany);
      return;
    }
    setError("");
    const seen = new Set<number>();
    const list: number[] = [];
    while (list.length < n) {
      const v = randInt(lo, hi);
      if (unique && seen.has(v)) continue;
      seen.add(v);
      list.push(v);
    }
    setOut(sorted ? list.sort((a, b) => a - b) : list);
  };
  const text = out.join(", ");
  return (
    <div className="mt-8 grid grid-cols-1 items-start gap-5 md:grid-cols-2">
      <Panel>
        <div className="grid grid-cols-2 gap-3">
          <Num
            label={r.min}
            value={min}
            onChange={setMin}
            min={-1e9}
            max={1e9}
          />
          <Num
            label={r.max}
            value={max}
            onChange={setMax}
            min={-1e9}
            max={1e9}
          />
        </div>
        <Num
          label={r.count}
          value={count}
          onChange={setCount}
          min={1}
          max={10000}
        />
        <Toggle label={r.unique} checked={unique} onChange={setUnique} />
        <Toggle label={r.sorted} checked={sorted} onChange={setSorted} />
        <button
          type="button"
          className={cn(btn(true), "w-full")}
          onClick={roll}
        >
          <Dices className="size-5" aria-hidden="true" /> {r.roll}
        </button>
        {error && <AlertBox kind="warn" title={error} />}
      </Panel>
      <Panel className="space-y-3">
        <div
          aria-live="polite"
          className="grid min-h-40 place-items-center text-center"
        >
          {out.length === 1 ? (
            <p className="rise font-display text-7xl font-black text-coral">
              {formatNumber(locale, out[0], { useGrouping: false })}
            </p>
          ) : out.length ? (
            <p className="max-h-80 overflow-auto font-display text-2xl leading-10 font-bold">
              {out
                .map((v) => formatNumber(locale, v, { useGrouping: false }))
                .join("، ")}
            </p>
          ) : (
            <p className="text-stone-400">{r.empty}</p>
          )}
        </div>
        {out.length > 1 && <CopyButton text={text} />}
      </Panel>
    </div>
  );
}

/* ================= Cities (qibla and time zones) ================= */

/* ================= Qibla ================= */

const KAABA = { lat: 21.4225, lon: 39.8262 };
const rad = (d: number) => (d * Math.PI) / 180;
const deg = (r: number) => (r * 180) / Math.PI;

export function qiblaBearing(lat: number, lon: number) {
  const f1 = rad(lat);
  const f2 = rad(KAABA.lat);
  const dl = rad(KAABA.lon - lon);
  const y = Math.sin(dl);
  const x = Math.cos(f1) * Math.tan(f2) - Math.sin(f1) * Math.cos(dl);
  return (deg(Math.atan2(y, x)) + 360) % 360;
}

function distanceKm(lat: number, lon: number) {
  const a =
    Math.sin(rad(KAABA.lat - lat) / 2) ** 2 +
    Math.cos(rad(lat)) *
      Math.cos(rad(KAABA.lat)) *
      Math.sin(rad(KAABA.lon - lon) / 2) ** 2;
  return 6371 * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

export function Qibla() {
  const { t, locale } = useTool();
  const q = t.qibla;
  const [mode, setMode] = useState<"city" | "coords">("city");
  const [city, setCity] = useState("0");
  const [lat, setLat] = useState<number | "">(30.0444);
  const [lon, setLon] = useState<number | "">(31.2357);
  const c = CITIES[+city];
  const la = mode === "city" ? c.lat : lat;
  const lo = mode === "city" ? c.lon : lon;
  const ok =
    la !== "" && lo !== "" && Math.abs(la) <= 90 && Math.abs(lo) <= 180;
  const b = ok ? qiblaBearing(la, lo) : 0;
  const dirs = q.dirs; // 8 compass points
  const point = dirs[Math.round(b / 45) % 8];
  return (
    <div className="mt-8 grid grid-cols-1 items-start gap-5 md:grid-cols-2">
      <Panel>
        <Segmented
          label={q.by}
          value={mode}
          onChange={setMode}
          options={[
            { value: "city", label: q.city },
            { value: "coords", label: q.coords },
          ]}
        />
        {mode === "city" ? (
          <Select
            label={q.city}
            value={city}
            onChange={setCity}
            options={CITIES.map((x, i) => ({
              value: String(i),
              label: cityName(x, locale),
            }))}
          />
        ) : (
          <div className="grid grid-cols-2 gap-3">
            <Num
              label={q.lat}
              value={lat}
              onChange={setLat}
              min={-90}
              max={90}
              step={0.01}
              decimal
            />
            <Num
              label={q.lon}
              value={lon}
              onChange={setLon}
              min={-180}
              max={180}
              step={0.01}
              decimal
            />
          </div>
        )}
        <p className="text-sm text-stone-500">{q.hint}</p>
      </Panel>
      <Panel className="text-center">
        <div
          aria-hidden="true"
          className="relative mx-auto aspect-square w-64 rounded-full border-4 border-stone-200 bg-stone-50"
        >
          {["N", "E", "S", "W"].map((n, i) => (
            <span
              key={n}
              className="absolute font-bold text-stone-400"
              style={{
                left: `${50 + 42 * Math.sin(rad(i * 90))}%`,
                top: `${50 - 42 * Math.cos(rad(i * 90))}%`,
                transform: "translate(-50%,-50%)",
              }}
            >
              {q.nesw[i]}
            </span>
          ))}
          <div
            className="absolute inset-0 transition-transform duration-500"
            style={{ transform: `rotate(${b}deg)` }}
          >
            <span className="absolute top-5 left-1/2 h-[42%] w-1.5 -translate-x-1/2 rounded-full bg-coral" />
            <span className="absolute top-2 left-1/2 -translate-x-1/2 text-2xl">
              🕋
            </span>
          </div>
          <span className="absolute top-1/2 left-1/2 size-4 -translate-1/2 rounded-full bg-ink" />
        </div>
        {ok && (
          <div aria-live="polite" className="mt-4 space-y-1">
            <p className="font-display text-4xl font-black">
              {formatDecimal(locale, b, 1)}°
            </p>
            <p className="font-bold">{fill(q.fromNorth, { dir: point })}</p>
            <p className="text-sm text-stone-500">
              {fill(q.distance, {
                n: formatNumber(locale, Math.round(distanceKm(la, lo))),
              })}
            </p>
          </div>
        )}
      </Panel>
    </div>
  );
}

/* ================= Time zones ================= */

/** Wall-clock time in a zone → the UTC instant. */
function zonedToUtc(wall: string, tz: string) {
  const m = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})/.exec(wall);
  if (!m) return null;
  const guess = Date.UTC(+m[1], +m[2] - 1, +m[3], +m[4], +m[5]);
  let utc = guess - offsetAt(tz, guess) * 60000;
  utc = guess - offsetAt(tz, utc) * 60000; // second pass handles DST edges
  return utc;
}

function nowWall(tz: string) {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: tz,
    hourCycle: "h23",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
  }).formatToParts(Date.now());
  const g = (k: string) => parts.find((p) => p.type === k)!.value;
  return `${g("year")}-${g("month")}-${g("day")}T${g("hour")}:${g("minute")}`;
}

const DEFAULT_ZONES = [0, 4, 8, 39, 47];

export function TimeZones() {
  const { t, locale } = useTool();
  const z = t.timeZones;
  const [from, setFrom] = useState("0");
  const [wall, setWall] = useState("");
  const [list, setList] = useState<number[]>(DEFAULT_ZONES);
  const [add, setAdd] = useState("1");
  const tick = useSyncExternalStore(
    (cb) => {
      const id = setInterval(cb, 10_000);
      return () => clearInterval(id);
    },
    // the current minute, so the snapshot only changes once a minute
    () => Math.floor(Date.now() / 60_000) * 60_000,
    () => 0,
  );
  const src = CITIES[+from];
  const utc = wall ? zonedToUtc(wall, src.tz) : tick || null;
  const baseOff = utc !== null ? offsetAt(src.tz, utc) : 0;
  const fmt = (tz: string) =>
    new Intl.DateTimeFormat(intlLocale(locale), {
      timeZone: tz,
      weekday: "short",
      hour: "numeric",
      minute: "2-digit",
    }).format(utc!);
  const diff = (m: number) => {
    if (m === 0) return z.same;
    const h = Math.abs(m) / 60;
    return fill(m > 0 ? z.ahead : z.behind, { n: formatDecimal(locale, h, 2) });
  };
  return (
    <div className="mt-8 grid grid-cols-1 items-start gap-5 md:grid-cols-2">
      <Panel>
        <Select
          label={z.from}
          value={from}
          onChange={setFrom}
          options={CITIES.map((c, i) => ({
            value: String(i),
            label: cityName(c, locale),
          }))}
        />
        <TextField
          label={z.time}
          type="datetime-local"
          dir="ltr"
          value={wall}
          onChange={(e) => setWall(e.target.value)}
        />
        <div className="flex gap-2">
          <button
            type="button"
            className={btn()}
            onClick={() => setWall(nowWall(src.tz))}
          >
            {z.useNow}
          </button>
          {wall && (
            <button type="button" className={btn()} onClick={() => setWall("")}>
              {z.live}
            </button>
          )}
        </div>
        <div className="flex items-end gap-2">
          <div className="min-w-0 flex-1">
            <Select
              label={z.add}
              value={add}
              onChange={setAdd}
              options={CITIES.map((c, i) => ({
                value: String(i),
                label: cityName(c, locale),
              }))}
            />
          </div>
          <button
            type="button"
            className={iconBtn}
            aria-label={z.add}
            onClick={() =>
              setList((l) => (l.includes(+add) ? l : [...l, +add]))
            }
          >
            <Plus className="size-5" aria-hidden="true" />
          </button>
        </div>
      </Panel>
      <Panel>
        {utc === null ? (
          <p className="text-stone-400">…</p>
        ) : (
          <ul className="divide-y divide-stone-100" aria-live="polite">
            {list.map((i) => {
              const c = CITIES[i];
              const off = offsetAt(c.tz, utc) - baseOff;
              return (
                <li key={i} className="flex items-center gap-3 py-3">
                  <div className="min-w-0 flex-1">
                    <p className="font-bold">{cityName(c, locale)}</p>
                    <p className="text-sm text-stone-500">{diff(off)}</p>
                  </div>
                  <p className="font-display text-xl font-black">{fmt(c.tz)}</p>
                  <button
                    type="button"
                    className="grid size-8 place-items-center rounded-full text-stone-400 hover:text-red-500"
                    aria-label={z.remove}
                    onClick={() => setList((l) => l.filter((x) => x !== i))}
                  >
                    <X className="size-4" aria-hidden="true" />
                  </button>
                </li>
              );
            })}
          </ul>
        )}
      </Panel>
    </div>
  );
}

/* ================= Hijri calendar ================= */

export function HijriCalendar() {
  const { t, locale, rtl } = useTool();
  const h = t.hijriCalendar;
  const today = useSyncExternalStore(
    () => () => {},
    () => {
      const d = new Date();
      return Date.UTC(d.getFullYear(), d.getMonth(), d.getDate());
    },
    () => 0,
  );
  const [offset, setOffset] = useState(0); // months from the current one
  const base = today ? new Date(today) : new Date(Date.UTC(2026, 0, 1));
  const y = base.getUTCFullYear();
  const m = base.getUTCMonth() + offset;
  const first = Date.UTC(y, m, 1);
  const days = new Date(Date.UTC(y, m + 1, 0)).getUTCDate();
  const weekStart = locale === "ar" ? 6 : 0; // Saturday or Sunday
  const lead = (new Date(first).getUTCDay() - weekStart + 7) % 7;
  const loc = intlLocale(locale);
  const hijri = (ms: number, o: Intl.DateTimeFormatOptions) =>
    new Intl.DateTimeFormat(`${loc}-u-ca-islamic-umalqura`, {
      timeZone: "UTC",
      ...o,
    }).format(ms);
  const greg = (ms: number, o: Intl.DateTimeFormatOptions) =>
    new Intl.DateTimeFormat(loc, { timeZone: "UTC", ...o }).format(ms);
  const last = Date.UTC(y, m, days);
  const hijriTitle = [
    ...new Set([
      hijri(first, { month: "long", year: "numeric" }),
      hijri(last, { month: "long", year: "numeric" }),
    ]),
  ].join(" – ");
  const weekdays = Array.from({ length: 7 }, (_, i) =>
    greg(Date.UTC(2024, 0, 7 + ((weekStart + i) % 7)), { weekday: "short" }),
  );
  const Prev = rtl ? ChevronRight : ChevronLeft;
  const Next = rtl ? ChevronLeft : ChevronRight;
  return (
    <div className="mt-8 space-y-4">
      <Panel>
        <div className="flex items-center justify-between gap-2">
          <button
            type="button"
            className={iconBtn}
            aria-label={h.prev}
            onClick={() => setOffset((o) => o - 1)}
          >
            <Prev className="size-5" aria-hidden="true" />
          </button>
          <div className="text-center">
            <p className="font-display text-2xl font-black">{hijriTitle}</p>
            <p className="text-sm text-stone-500">
              {greg(first, { month: "long", year: "numeric" })}
            </p>
          </div>
          <button
            type="button"
            className={iconBtn}
            aria-label={h.next}
            onClick={() => setOffset((o) => o + 1)}
          >
            <Next className="size-5" aria-hidden="true" />
          </button>
        </div>
        {offset !== 0 && (
          <button
            type="button"
            className="mx-auto block text-sm font-bold text-coral"
            onClick={() => setOffset(0)}
          >
            {h.today}
          </button>
        )}
        <div className="grid grid-cols-7 gap-1 text-center text-xs font-bold text-stone-500">
          {weekdays.map((w) => (
            <span key={w}>{w}</span>
          ))}
        </div>
        <div className="grid grid-cols-7 gap-1">
          {Array.from({ length: lead }, (_, i) => (
            <span key={`x${i}`} />
          ))}
          {Array.from({ length: days }, (_, i) => {
            const ms = Date.UTC(y, m, i + 1);
            const isToday = ms === today;
            return (
              <div
                key={i}
                className={cn(
                  "rounded-xl border p-1.5 text-center",
                  isToday
                    ? "border-coral bg-orange-50"
                    : "border-stone-100 bg-white",
                )}
              >
                <p className="font-display text-lg leading-6 font-black">
                  {hijri(ms, { day: "numeric" })}
                </p>
                <p className="text-[11px] text-stone-500">
                  {greg(ms, { day: "numeric", month: "short" })}
                </p>
              </div>
            );
          })}
        </div>
        <p className="text-sm text-stone-500">{h.hint}</p>
      </Panel>
    </div>
  );
}
