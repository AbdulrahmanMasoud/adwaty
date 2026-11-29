"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { LOCALES, type Locale } from "@/i18n/locales";
import { cn } from "@/lib/cn";

/** Links to the same page in every other language. */
export function LanguageSwitcher({
  current,
  label,
  className,
}: {
  current: Locale;
  label: string;
  className?: string;
}) {
  const pathname = usePathname();
  const rest = pathname.split("/").slice(2).join("/");
  return (
    <nav aria-label={label} className={cn("flex flex-wrap gap-2", className)}>
      {LOCALES.map((l) => (
        <Link
          key={l.code}
          href={`/${l.code}${rest ? `/${rest}` : ""}`}
          hrefLang={l.code}
          lang={l.code}
          aria-current={l.code === current ? "true" : undefined}
          className="rounded-full border border-stone-200 bg-white px-3 py-1.5 text-sm font-bold aria-[current=true]:border-ink aria-[current=true]:bg-ink aria-[current=true]:text-white"
        >
          {l.name}
        </Link>
      ))}
    </nav>
  );
}
