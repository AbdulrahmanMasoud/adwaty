import Link from "next/link";
import type { ReactNode } from "react";
import { cn } from "@/lib/cn";
import type { Admin } from "@/lib/admin/session";
import { toolText } from "@/tools";
import { logout } from "./actions";

export const STATUS: Record<string, { label: string; cls: string }> = {
  new: { label: "جديد", cls: "bg-coral/15 text-coral" },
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
export const fmtDateTime = (x: Date) => dt.format(x);
/** YYYY-MM-DD, `days` from today (UTC) */
export const isoDay = (days = 0) =>
  new Date(Date.now() + days * 864e5).toISOString().slice(0, 10);

/** YYYY-MM-DD → readable */
export const fmtDay = (iso: string) => d.format(new Date(`${iso}T00:00:00Z`));

export function Badge({ status }: { status: string }) {
  const s = STATUS[status] ?? { label: status, cls: "bg-stone-200" };
  return (
    <span className={cn("rounded-full px-2.5 py-0.5 text-xs font-bold", s.cls)}>
      {s.label}
    </span>
  );
}

export function Card({
  title,
  children,
  className,
}: {
  title?: ReactNode;
  children: ReactNode;
  className?: string;
}) {
  return (
    <section
      className={cn(
        "rounded-2xl border border-stone-200 bg-white p-5",
        className,
      )}
    >
      {title && (
        <h2 className="mb-3 font-display text-lg font-black">{title}</h2>
      )}
      {children}
    </section>
  );
}

export const button =
  "inline-flex h-11 items-center justify-center rounded-full px-5 font-bold transition disabled:opacity-50";
export const primary = cn(button, "bg-coral text-white hover:brightness-105");
export const secondary = cn(
  button,
  "border border-stone-300 bg-white hover:bg-stone-100",
);

const NAV = [
  { href: "/admin", label: "الرئيسية" },
  { href: "/admin/reports", label: "البلاغات" },
  { href: "/admin/rules", label: "القواعد" },
];

export function Shell({
  admin,
  title,
  children,
}: {
  admin: Admin;
  title: string;
  children: ReactNode;
}) {
  return (
    <div className="mx-auto max-w-5xl px-4 py-6">
      <header className="mb-6 flex flex-wrap items-center gap-3">
        <Link href="/admin" className="font-display text-xl font-black">
          لوحة أدواتي
        </Link>
        <nav className="flex flex-wrap gap-1">
          {NAV.map((n) => (
            <Link
              key={n.href}
              href={n.href}
              className="rounded-full px-3 py-1.5 font-bold text-stone-600 hover:bg-stone-200"
            >
              {n.label}
            </Link>
          ))}
        </nav>
        <form action={logout} className="ms-auto flex items-center gap-2">
          <span className="text-sm text-stone-500" dir="ltr">
            {admin.email}
          </span>
          <button className="rounded-full px-3 py-1.5 text-sm font-bold hover:bg-stone-200">
            خروج
          </button>
        </form>
      </header>
      <h1 className="mb-5 font-display text-2xl font-black">{title}</h1>
      <div className="space-y-5">{children}</div>
    </div>
  );
}
