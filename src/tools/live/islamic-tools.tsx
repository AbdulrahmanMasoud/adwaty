"use client";

import { useState, useSyncExternalStore } from "react";
import { Choice, Select } from "@/components/ui/choice";
import { TextField, Toggle } from "@/components/ui/fields";
import { useTool } from "@/components/tools/tool-context";
import { fill, formatDecimal, formatNumber, intlLocale } from "@/i18n/format";
import type { Locale } from "@/i18n/locales";
import { cn } from "@/lib/cn";
import {
  defaultHanafi,
  defaultMethod,
  describe,
  METHODS,
  prayerDay,
  PRAYERS,
  type Method,
} from "@/tools/engine/prayer";
import { CITIES, cityName } from "./cities";
import { Panel } from "./shared";

/* ---------- clock and place ---------- */

const noop = () => () => {};
function subscribeSecond(cb: () => void) {
  const id = setInterval(cb, 1000);
  return () => clearInterval(id);
}
/** Current instant, ticking each second; 0 while prerendering. */
function useNow() {
  return useSyncExternalStore(
    subscribeSecond,
    // whole seconds, so the snapshot is stable between ticks
    () => Math.floor(Date.now() / 1000) * 1000,
    () => 0,
  );
}
/** The city in the visitor's own time zone, if we list it. */
function useHomeCity(fallback: number) {
  const tz = useSyncExternalStore(
    noop,
    () => Intl.DateTimeFormat().resolvedOptions().timeZone,
    () => "",
  );
  const i = CITIES.findIndex((c) => c.tz === tz);
  return i >= 0 ? i : fallback;
}

/** y/m/d of an instant in a zone. */
function ymdIn(tz: string, at: number) {
  const p = new Intl.DateTimeFormat("en-CA", {
    timeZone: tz,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(at);
  const [y, m, d] = p.split("-").map(Number);
  return { y, m, d };
}

function hms(l: Locale, ms: number) {
  const s = Math.max(0, Math.floor(ms / 1000));
  const p = (n: number) => formatNumber(l, n).padStart(2, formatNumber(l, 0));
  return `${p(Math.floor(s / 3600))}:${p(Math.floor(s / 60) % 60)}:${p(s % 60)}`;
}

/* ================= Prayer times ================= */

export function PrayerTimesTool() {
  const { t, locale } = useTool();
  const p = t.prayerTimes;
  const home = useHomeCity(locale === "ar" ? 0 : 39);
  const [picked, setPicked] = useState<string | null>(null);
  const cityIdx = picked === null ? home : +picked;
  const city = CITIES[cityIdx];
  const [method, setMethod] = useState<Method | null>(null);
  const [hanafi, setHanafi] = useState<boolean | null>(null);
  const m = method ?? defaultMethod(city.tz);
  const h = hanafi ?? defaultHanafi(city.tz);
  const now = useNow();
  const [dateIn, setDateIn] = useState("");
  const today = now ? ymdIn(city.tz, now) : null;
  const day = /^\d{4}-\d{2}-\d{2}$/.test(dateIn)
    ? (() => {
        const [y, mo, d] = dateIn.split("-").map(Number);
        return { y, m: mo, d };
      })()
    : today;

  const time = new Intl.DateTimeFormat(intlLocale(locale), {
    timeZone: city.tz,
    hour: "numeric",
    minute: "2-digit",
  });
  const info = describe(m);
  const methodLabel = (x: Method) => p.methods[x];

  let body = <p className="text-sm text-stone-500">{p.loading}</p>;
  if (day) {
    const times = prayerDay(city.lat, city.lon, day.y, day.m, day.d, m, h);
    const isToday =
      today && today.y === day.y && today.m === day.m && today.d === day.d;
    // next prayer (sunrise isn't a prayer, but people still count down to it)
    let next: { name: (typeof PRAYERS)[number]; at: number } | null = null;
    if (isToday) {
      for (const k of PRAYERS)
        if (times[k].getTime() > now) {
          next = { name: k, at: times[k].getTime() };
          break;
        }
      if (!next) {
        const tm = new Date(Date.UTC(day.y, day.m - 1, day.d) + 864e5);
        const f = prayerDay(
          city.lat,
          city.lon,
          tm.getUTCFullYear(),
          tm.getUTCMonth() + 1,
          tm.getUTCDate(),
          m,
          h,
        ).fajr;
        next = { name: "fajr", at: f.getTime() };
      }
    }
    body = (
      <div className="space-y-4">
        {next && (
          <div className="rounded-2xl bg-coral p-4 text-white">
            <p className="text-sm text-white/85">
              {fill(p.nextIn, { prayer: p.names[next.name] })}
            </p>
            <p
              dir="ltr"
              className="font-display text-4xl font-black tabular-nums"
            >
              {hms(locale, next.at - now)}
            </p>
          </div>
        )}
        <ul className="divide-y divide-stone-100 rounded-2xl border border-stone-200 bg-white">
          {PRAYERS.map((k) => (
            <li
              key={k}
              className={cn(
                "flex items-center justify-between px-4 py-3",
                next?.name === k && "bg-coral/10 font-bold",
                k === "sunrise" && "text-stone-500",
              )}
            >
              <span>{p.names[k]}</span>
              <span className="font-display text-xl font-bold tabular-nums">
                {time.format(times[k])}
              </span>
            </li>
          ))}
        </ul>
        <MonthTable
          lat={city.lat}
          lon={city.lon}
          y={day.y}
          mo={day.m}
          method={m}
          hanafi={h}
          fmt={time}
          today={isToday ? day.d : 0}
        />
      </div>
    );
  }

  return (
    <div className="mt-8 grid grid-cols-1 items-start gap-5 md:grid-cols-2">
      <Panel>
        <Select
          label={p.city}
          value={String(cityIdx)}
          onChange={(v) => {
            setPicked(v);
            setMethod(null);
            setHanafi(null);
          }}
          options={CITIES.map((x, i) => ({
            value: String(i),
            label: cityName(x, locale),
          }))}
        />
        <TextField
          label={p.date}
          type="date"
          dir="ltr"
          value={dateIn || (today ? isoOf(today) : "")}
          onChange={(e) => setDateIn(e.target.value)}
        />
        <Choice
          label={p.method}
          value={m}
          onChange={setMethod}
          options={METHODS.map((x) => ({ value: x, label: methodLabel(x) }))}
        />
        <p className="text-sm text-stone-500">
          {info.interval
            ? fill(p.anglesInterval, {
                fajr: formatDecimal(locale, info.fajr, 1),
                min: formatNumber(locale, info.interval),
              })
            : fill(p.angles, {
                fajr: formatDecimal(locale, info.fajr, 1),
                isha: formatDecimal(locale, info.isha, 1),
              })}
          {m === "ummalqura" && ` ${p.ramadanIsha}`}
        </p>
        <Toggle label={p.hanafi} checked={h} onChange={setHanafi} />
        <p className="text-sm text-stone-500">{p.hint}</p>
      </Panel>
      <div aria-live="polite">{body}</div>
    </div>
  );
}

const isoOf = (a: { y: number; m: number; d: number }) =>
  `${a.y}-${String(a.m).padStart(2, "0")}-${String(a.d).padStart(2, "0")}`;

function MonthTable({
  lat,
  lon,
  y,
  mo,
  method,
  hanafi,
  fmt,
  today,
}: {
  lat: number;
  lon: number;
  y: number;
  mo: number;
  method: Method;
  hanafi: boolean;
  fmt: Intl.DateTimeFormat;
  today: number;
}) {
  const { t, locale } = useTool();
  const p = t.prayerTimes;
  const days = new Date(Date.UTC(y, mo, 0)).getUTCDate();
  const monthName = new Intl.DateTimeFormat(intlLocale(locale), {
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  }).format(Date.UTC(y, mo - 1, 1));
  return (
    <details className="rounded-2xl border border-stone-200 bg-white">
      <summary className="cursor-pointer px-4 py-3 font-bold">
        {fill(p.month, { month: monthName })}
      </summary>
      <div className="overflow-x-auto">
        <table className="w-full text-center text-sm tabular-nums">
          <thead className="bg-stone-50 text-stone-500">
            <tr>
              <th className="px-2 py-2">{p.day}</th>
              {PRAYERS.map((k) => (
                <th key={k} className="px-2 py-2 font-medium">
                  {p.names[k]}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {Array.from({ length: days }, (_, i) => {
              const r = prayerDay(lat, lon, y, mo, i + 1, method, hanafi);
              return (
                <tr
                  key={i}
                  className={cn(
                    "border-t border-stone-100",
                    today === i + 1 && "bg-coral/10 font-bold",
                  )}
                >
                  <td className="px-2 py-1.5">{formatNumber(locale, i + 1)}</td>
                  {PRAYERS.map((k) => (
                    <td key={k} className="px-2 py-1.5 whitespace-nowrap">
                      {fmt.format(r[k])}
                    </td>
                  ))}
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </details>
  );
}

/* ================= Ramadan countdown ================= */

const hijri = new Intl.DateTimeFormat("en-u-ca-islamic-umalqura", {
  day: "numeric",
  month: "numeric",
  year: "numeric",
  timeZone: "UTC",
});
function hijriParts(utcDay: number) {
  const o = Object.fromEntries(
    hijri.formatToParts(utcDay).map((x) => [x.type, x.value]),
  );
  return { d: +o.day, m: +o.month, y: parseInt(o.year, 10) };
}

/** First day on or after `from` (UTC midnight) with this Hijri month/day. */
function nextHijri(from: number, month: number, day: number) {
  for (let i = 0; i < 400; i++) {
    const at = from + i * 864e5;
    const h = hijriParts(at);
    if (h.m === month && h.d === day) return { at, year: h.y };
  }
  return null;
}

export function RamadanCountdown() {
  const { t, locale } = useTool();
  const r = t.ramadanCountdown;
  const now = useNow();
  if (!now)
    return (
      <Panel className="mt-8">
        <p className="text-sm text-stone-500">{r.loading}</p>
      </Panel>
    );
  const local = new Date(now);
  const todayUtc = Date.UTC(
    local.getFullYear(),
    local.getMonth(),
    local.getDate(),
  );
  const h = hijriParts(todayUtc);
  const inRamadan = h.m === 9;
  const ramadan = inRamadan ? null : nextHijri(todayUtc, 9, 1);
  const fitr = nextHijri(todayUtc + 864e5, 10, 1);
  const adha = nextHijri(todayUtc + 864e5, 12, 10);
  const long = new Intl.DateTimeFormat(intlLocale(locale), {
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  });
  // countdown to local midnight that starts the day
  const toLocal = (utcDay: number) => {
    const d = new Date(utcDay);
    return new Date(
      d.getUTCFullYear(),
      d.getUTCMonth(),
      d.getUTCDate(),
    ).getTime();
  };
  const target = ramadan ? toLocal(ramadan.at) : fitr ? toLocal(fitr.at) : 0;
  const left = Math.max(0, target - now);
  const parts = [
    [Math.floor(left / 864e5), r.units.d],
    [Math.floor(left / 36e5) % 24, r.units.h],
    [Math.floor(left / 6e4) % 60, r.units.m],
    [Math.floor(left / 1e3) % 60, r.units.s],
  ] as const;
  return (
    <div className="mt-8 grid grid-cols-1 items-start gap-5 md:grid-cols-2">
      <div className="space-y-4">
        <div className="rounded-3xl bg-coral p-5 text-white">
          <p className="text-white/85">
            {inRamadan
              ? fill(r.dayOf, { n: formatNumber(locale, h.d) })
              : fill(r.until, {
                  year: formatNumber(locale, ramadan?.year ?? h.y + 1, {
                    useGrouping: false,
                  }),
                })}
          </p>
          {inRamadan && <p className="mt-1 text-white/85">{r.untilEid}</p>}
          <div className="mt-3 grid grid-cols-4 gap-2 text-center">
            {parts.map(([n, u]) => (
              <div key={u} className="rounded-2xl bg-white/15 py-2">
                <p className="font-display text-3xl font-black tabular-nums">
                  {formatNumber(locale, n)}
                </p>
                <p className="text-xs text-white/85">{u}</p>
              </div>
            ))}
          </div>
        </div>
        <Panel>
          <dl className="space-y-3">
            {ramadan && <Row label={r.start} value={long.format(ramadan.at)} />}
            {fitr && <Row label={r.fitr} value={long.format(fitr.at)} />}
            {adha && <Row label={r.adha} value={long.format(adha.at)} />}
          </dl>
        </Panel>
      </div>
      <Panel>
        <p className="font-bold">{r.noteTitle}</p>
        <p className="text-sm leading-7 text-stone-600">{r.note}</p>
      </Panel>
    </div>
  );
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex flex-wrap items-baseline justify-between gap-2">
      <dt className="text-stone-500">{label}</dt>
      <dd className="font-bold">{value}</dd>
    </div>
  );
}
