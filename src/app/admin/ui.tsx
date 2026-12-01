import type { ReactNode } from "react";
import { cn } from "@/lib/cn";
import { toolText } from "@/tools";

export const STATUS: Record<string, { label: string; cls: string }> = {
  new: { label: "جديد", cls: "bg-coral-soft text-coral-dark" },
  checking: { label: "بنراجعه", cls: "bg-amber-100 text-amber-800" },
  fixed: { label: "اتصلح", cls: "bg-teal-100 text-teal-800" },
  not_a_bug: { label: "مش غلط", cls: "bg-stone-200 text-stone-700" },
  duplicate: { label: "مكرر", cls: "bg-stone-200 text-stone-700" },
};

export const ACTION: Record<string, string> = {
  edit: "تعديل",
  reviewed: "اتراجعت",
  restore: "رجوع لنسخة",
  reset: "رجوع لملف الكود",
};

export const toolName = (id: string) => toolText("ar", id)?.name ?? id;

const dt = new Intl.DateTimeFormat("ar-EG-u-nu-latn", {
  dateStyle: "medium",
  timeStyle: "short",
  timeZone: "Africa/Cairo",
});
const d = new Intl.DateTimeFormat("ar-EG-u-nu-latn", {
  dateStyle: "medium",
  timeZone: "UTC",
});
const num = new Intl.NumberFormat("en-US");
export const fmtDateTime = (x: Date) => dt.format(x);
/** YYYY-MM-DD → readable */
export const fmtDay = (iso: string) => d.format(new Date(`${iso}T00:00:00Z`));
export const fmtNum = (n: number) => num.format(n);
export const fmtPct = (n: number) =>
  `${n >= 10 || n === 0 ? Math.round(n) : n.toFixed(1)}%`;

/** YYYY-MM-DD, `days` from today (UTC) */
export const isoDay = (days = 0) =>
  new Date(Date.now() + days * 864e5).toISOString().slice(0, 10);

/** "منذ ٣ ساعات" style, for last-seen columns */
const rtf = new Intl.RelativeTimeFormat("ar-EG-u-nu-latn", { numeric: "auto" });
export function ago(x: Date | null | undefined, now = Date.now()) {
  if (!x) return "—";
  const s = (x.getTime() - now) / 1000;
  const units: [Intl.RelativeTimeFormatUnit, number][] = [
    ["year", 31536000],
    ["month", 2592000],
    ["day", 86400],
    ["hour", 3600],
    ["minute", 60],
  ];
  for (const [unit, sec] of units)
    if (Math.abs(s) >= sec) return rtf.format(Math.round(s / sec), unit);
  return rtf.format(Math.round(s), "second");
}

export function Badge({ status }: { status: string }) {
  const s = STATUS[status] ?? { label: status, cls: "bg-stone-200" };
  return <Pill className={s.cls}>{s.label}</Pill>;
}

export function Pill({
  children,
  className,
}: {
  children: ReactNode;
  className?: string;
}) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-bold whitespace-nowrap",
        className ?? "bg-stone-100 text-stone-700",
      )}
    >
      {children}
    </span>
  );
}

export function PageHeader({
  title,
  sub,
  actions,
}: {
  title: ReactNode;
  sub?: ReactNode;
  actions?: ReactNode;
}) {
  return (
    <div className="mb-6 flex flex-wrap items-end gap-3">
      <div className="min-w-0 flex-1">
        <h1 className="font-display text-2xl font-black md:text-3xl">
          {title}
        </h1>
        {sub && <p className="mt-1 text-stone-500">{sub}</p>}
      </div>
      {actions && <div className="flex flex-wrap gap-2">{actions}</div>}
    </div>
  );
}

export function Card({
  title,
  action,
  children,
  className,
  flush,
}: {
  title?: ReactNode;
  action?: ReactNode;
  children: ReactNode;
  className?: string;
  /** no inner padding (tables run edge to edge) */
  flush?: boolean;
}) {
  return (
    <section
      className={cn(
        "rounded-2xl border border-stone-200 bg-white shadow-[0_1px_2px_rgb(0_0_0/0.03)]",
        className,
      )}
    >
      {(title || action) && (
        <div className="flex items-center gap-3 px-5 pt-4 pb-1">
          {title && (
            <h2 className="flex-1 font-display text-base font-black">
              {title}
            </h2>
          )}
          {action}
        </div>
      )}
      <div className={flush ? "pb-2" : "p-5 pt-3"}>{children}</div>
    </section>
  );
}

/** A headline number with an optional change against the previous period. */
export function Stat({
  label,
  value,
  delta,
  hint,
  href,
}: {
  label: string;
  value: ReactNode;
  /** percent change; positive is shown as good */
  delta?: number | null;
  hint?: ReactNode;
  href?: string;
}) {
  const body = (
    <div className="h-full rounded-2xl border border-stone-200 bg-white p-4 transition hover:border-stone-300">
      <p className="text-sm text-stone-500">{label}</p>
      <p className="mt-1 font-display text-3xl font-black tabular-nums">
        {value}
      </p>
      <p className="mt-1 flex flex-wrap items-center gap-2 text-xs text-stone-500">
        {delta != null && Number.isFinite(delta) && (
          <span
            className={cn(
              "rounded-md px-1.5 py-0.5 font-bold",
              delta > 0
                ? "bg-teal-50 text-teal-700"
                : delta < 0
                  ? "bg-red-50 text-red-700"
                  : "bg-stone-100 text-stone-600",
            )}
          >
            {delta > 0 ? "▲" : delta < 0 ? "▼" : "•"} {fmtPct(Math.abs(delta))}
          </span>
        )}
        {hint}
      </p>
    </div>
  );
  return href ? (
    <a href={href} className="block h-full">
      {body}
    </a>
  ) : (
    body
  );
}

export function Empty({ children }: { children: ReactNode }) {
  return <p className="py-6 text-center text-sm text-stone-500">{children}</p>;
}

/** A row with a thin bar showing its share of the largest value. */
export function BarRow({
  label,
  value,
  max,
  extra,
}: {
  label: ReactNode;
  value: number;
  max: number;
  extra?: ReactNode;
}) {
  const w = max > 0 ? Math.max(2, (value / max) * 100) : 0;
  return (
    <div
      className="relative flex items-center gap-3 px-5 py-2 text-sm"
      title={`${fmtNum(value)}`}
    >
      <span
        aria-hidden
        className="absolute inset-y-1 start-3 rounded-md bg-coral-soft"
        style={{ width: `calc(${w}% - 1.5rem)` }}
      />
      <span className="relative min-w-0 flex-1 truncate font-bold">
        {label}
      </span>
      {extra && <span className="relative text-stone-500">{extra}</span>}
      <span className="relative w-14 text-end font-bold tabular-nums">
        {fmtNum(value)}
      </span>
    </div>
  );
}

const btn =
  "inline-flex h-10 items-center justify-center gap-2 rounded-xl px-4 text-sm font-bold transition disabled:opacity-50";
export const primary = cn(btn, "bg-coral text-white hover:bg-coral-dark");
export const secondary = cn(
  btn,
  "border border-stone-300 bg-white text-stone-800 hover:bg-stone-50",
);
export const danger = cn(
  btn,
  "border border-red-200 bg-white text-red-700 hover:bg-red-50",
);
export const ghost = cn(btn, "text-stone-600 hover:bg-stone-100");

export const field =
  "w-full rounded-xl border border-stone-300 bg-white px-3 py-2.5 outline-none focus:border-coral focus:ring-2 focus:ring-coral/20";

/** Notice line under a page header (saved / denied / errors). */
export function Notice({
  kind = "ok",
  children,
}: {
  kind?: "ok" | "warn" | "error";
  children: ReactNode;
}) {
  return (
    <p
      role="status"
      className={cn(
        "mb-5 rounded-xl border p-3 text-sm",
        kind === "ok" && "border-teal-200 bg-teal-50 text-teal-800",
        kind === "warn" && "border-amber-200 bg-amber-50 text-amber-900",
        kind === "error" && "border-red-200 bg-red-50 text-red-800",
      )}
    >
      {children}
    </p>
  );
}

/** Table with the dashboard's look; columns scroll sideways on phones. */
export function Table({ children }: { children: ReactNode }) {
  return (
    <div className="overflow-x-auto">
      <table className="w-full min-w-[560px] text-sm [&_td]:px-5 [&_td]:py-2.5 [&_th]:px-5 [&_th]:py-2 [&_th]:text-start [&_th]:text-xs [&_th]:font-bold [&_th]:text-stone-500 [&_tbody_tr]:border-t [&_tbody_tr]:border-stone-100 [&_tbody_tr:hover]:bg-stone-50">
        {children}
      </table>
    </div>
  );
}
