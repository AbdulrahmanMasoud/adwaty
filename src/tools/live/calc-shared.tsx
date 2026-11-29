"use client";

import { useState, useSyncExternalStore, type ReactNode } from "react";
import { cn } from "@/lib/cn";
import { Panel } from "./shared";

/* ================= shared pieces ================= */

/** Inputs on one side, results on the other (stacked on phones). */
export function Layout({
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

export type Stat = { label: string; value: ReactNode; sub?: ReactNode };

/** Result tiles; the first one is the headline. */
export function Stats({ items, cols = 2 }: { items: Stat[]; cols?: 2 | 3 }) {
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

export const isNum = (v: number | ""): v is number =>
  v !== "" && Number.isFinite(v);

/* ---------- dates (calendar dates, no time zones) ---------- */

export type Ymd = { y: number; m: number; d: number };

export function parseDate(s: string): Ymd | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s);
  return m ? { y: +m[1], m: +m[2], d: +m[3] } : null;
}
export const toUtc = (a: Ymd) => Date.UTC(a.y, a.m - 1, a.d);
export const daysBetween = (a: Ymd, b: Ymd) =>
  Math.round((toUtc(b) - toUtc(a)) / 864e5);
export const daysInMonth = (y: number, m: number) =>
  new Date(Date.UTC(y, m, 0)).getUTCDate();
export const iso = (a: Ymd) =>
  `${a.y}-${String(a.m).padStart(2, "0")}-${String(a.d).padStart(2, "0")}`;

/** Calendar difference a → b (a <= b) in years, months and days. */
export function ymdDiff(a: Ymd, b: Ymd) {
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
export function useToday() {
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
export function useDateState(initial: "today" | string) {
  const today = useToday();
  const [value, setValue] = useState<string | null>(null);
  return [value ?? (initial === "today" ? today : initial), setValue] as const;
}
