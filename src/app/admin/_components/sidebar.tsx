"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState, type ReactNode } from "react";
import {
  Activity,
  BarChart3,
  ExternalLink,
  Flag,
  LayoutDashboard,
  LogOut,
  Menu,
  ScrollText,
  Server,
  ShieldCheck,
  SlidersHorizontal,
  UserCog,
  Users,
  Wrench,
  X,
} from "lucide-react";
import { cn } from "@/lib/cn";
import type { Perm, Role } from "@/lib/admin/roles";
import { ROLE_LABEL } from "@/lib/admin/roles";
import { logout } from "../actions";

type Item = {
  href: string;
  label: string;
  icon: typeof Activity;
  perm?: Perm;
  badge?: "reports" | "due";
};

const GROUPS: { title: string; items: Item[] }[] = [
  {
    title: "نظرة عامة",
    items: [
      { href: "/admin", label: "الرئيسية", icon: LayoutDashboard },
      {
        href: "/admin/analytics",
        label: "الأناليتكس",
        icon: BarChart3,
        perm: "analytics",
      },
    ],
  },
  {
    title: "المحتوى",
    items: [
      { href: "/admin/tools", label: "الأدوات", icon: Wrench, perm: "tools" },
      {
        href: "/admin/rules",
        label: "القواعد",
        icon: SlidersHorizontal,
        perm: "rules",
        badge: "due",
      },
      {
        href: "/admin/reports",
        label: "البلاغات",
        icon: Flag,
        perm: "reports",
        badge: "reports",
      },
    ],
  },
  {
    title: "الناس",
    items: [
      { href: "/admin/users", label: "المستخدمين", icon: Users },
      {
        href: "/admin/team",
        label: "فريق الأدمن",
        icon: ShieldCheck,
        perm: "team",
      },
    ],
  },
  {
    title: "النظام",
    items: [
      {
        href: "/admin/system",
        label: "حالة السيرفر",
        icon: Server,
        perm: "system",
      },
      {
        href: "/admin/activity",
        label: "سجل النشاط",
        icon: ScrollText,
        perm: "audit",
      },
      { href: "/admin/account", label: "حسابي", icon: UserCog },
    ],
  },
];

export function AdminFrame({
  email,
  name,
  role,
  perms,
  counts,
  children,
}: {
  email: string;
  name: string;
  role: Role;
  perms: Perm[];
  counts: { reports: number; due: number };
  children: ReactNode;
}) {
  const path = usePathname();
  // the drawer belongs to the page it was opened on: following a link closes it
  const [openOn, setOpenOn] = useState<string | null>(null);
  const open = openOn === path;
  const setOpen = (v: boolean) => setOpenOn(v ? path : null);

  const active = (href: string) =>
    href === "/admin" ? path === "/admin" : path.startsWith(href);

  const nav = (
    <nav aria-label="القائمة" className="flex flex-col gap-6">
      {GROUPS.map((g) => {
        const items = g.items.filter((i) => !i.perm || perms.includes(i.perm));
        if (!items.length) return null;
        return (
          <div key={g.title}>
            <p className="mb-2 px-3 text-xs font-bold tracking-wide text-stone-400">
              {g.title}
            </p>
            <ul className="space-y-0.5">
              {items.map((i) => {
                const n = i.badge ? counts[i.badge] : 0;
                const on = active(i.href);
                return (
                  <li key={i.href}>
                    <Link
                      href={i.href}
                      aria-current={on ? "page" : undefined}
                      className={cn(
                        "flex items-center gap-3 rounded-xl px-3 py-2 text-[15px] font-bold transition",
                        on
                          ? "bg-coral-soft text-coral-dark"
                          : "text-stone-600 hover:bg-stone-100 hover:text-stone-900",
                      )}
                    >
                      <i.icon className="size-[18px] shrink-0" aria-hidden />
                      <span className="flex-1">{i.label}</span>
                      {n > 0 && (
                        <span
                          className={cn(
                            "min-w-6 rounded-full px-1.5 text-center text-xs leading-5 font-bold",
                            i.badge === "due"
                              ? "bg-amber-100 text-amber-800"
                              : "bg-coral text-white",
                          )}
                        >
                          {n}
                        </span>
                      )}
                    </Link>
                  </li>
                );
              })}
            </ul>
          </div>
        );
      })}
    </nav>
  );

  const user = (
    <div className="border-t border-stone-200 p-3">
      <div className="flex items-center gap-3 rounded-xl p-2">
        <span className="grid size-9 shrink-0 place-items-center rounded-full bg-stone-900 text-sm font-black text-white">
          {(name || email).slice(0, 1).toUpperCase()}
        </span>
        <div className="min-w-0 flex-1">
          <p className="truncate text-sm font-bold">
            {name || email.split("@")[0]}
          </p>
          <p className="truncate text-xs text-stone-500">{ROLE_LABEL[role]}</p>
        </div>
        <form action={logout}>
          <button
            title="خروج"
            aria-label="خروج"
            className="grid size-9 place-items-center rounded-lg text-stone-500 hover:bg-stone-100 hover:text-stone-900"
          >
            <LogOut className="size-[18px]" />
          </button>
        </form>
      </div>
    </div>
  );

  const brand = (
    <div className="flex h-16 items-center gap-2 px-5">
      <span className="grid size-8 place-items-center rounded-lg bg-coral font-display text-lg font-black text-white">
        أ
      </span>
      <span className="font-display text-lg font-black">لوحة أدواتي</span>
    </div>
  );

  return (
    <div className="min-h-dvh bg-stone-50 lg:grid lg:grid-cols-[260px_1fr]">
      {/* desktop sidebar */}
      <aside className="sticky top-0 hidden h-dvh flex-col border-e border-stone-200 bg-white lg:flex">
        {brand}
        <div className="flex-1 overflow-y-auto px-3 py-4">{nav}</div>
        {user}
      </aside>

      {/* phone drawer */}
      {open && (
        <div className="fixed inset-0 z-40 lg:hidden">
          <button
            aria-label="اقفل القائمة"
            className="absolute inset-0 bg-stone-900/40"
            onClick={() => setOpen(false)}
          />
          <aside className="absolute inset-y-0 start-0 flex w-[280px] max-w-[85vw] flex-col bg-white shadow-xl">
            <div className="flex items-center justify-between pe-3">
              {brand}
              <button
                aria-label="اقفل القائمة"
                onClick={() => setOpen(false)}
                className="grid size-10 place-items-center rounded-lg hover:bg-stone-100"
              >
                <X className="size-5" />
              </button>
            </div>
            <div className="flex-1 overflow-y-auto px-3 py-2">{nav}</div>
            {user}
          </aside>
        </div>
      )}

      <div className="min-w-0">
        <header className="sticky top-0 z-30 flex h-16 items-center gap-3 border-b border-stone-200 bg-white/90 px-4 backdrop-blur lg:px-8">
          <button
            aria-label="افتح القائمة"
            onClick={() => setOpen(true)}
            className="grid size-10 place-items-center rounded-lg hover:bg-stone-100 lg:hidden"
          >
            <Menu className="size-5" />
          </button>
          <span className="font-display font-black lg:hidden">لوحة أدواتي</span>
          <div className="ms-auto flex items-center gap-2">
            <Link
              href="/"
              target="_blank"
              className="hidden items-center gap-1.5 rounded-lg px-3 py-2 text-sm font-bold text-stone-600 hover:bg-stone-100 sm:flex"
            >
              <ExternalLink className="size-4" /> افتح الموقع
            </Link>
            <span className="hidden text-sm text-stone-500 md:inline" dir="ltr">
              {email}
            </span>
          </div>
        </header>
        <main className="mx-auto max-w-6xl px-4 py-6 lg:px-8 lg:py-8">
          {children}
        </main>
      </div>
    </div>
  );
}
