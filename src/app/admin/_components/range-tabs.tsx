import Link from "next/link";
import { cn } from "@/lib/cn";
import { RANGES, type Range } from "@/lib/admin/stats";

/** 7 / 30 / 90 days, kept in the URL so a view can be shared or reloaded. */
export function RangeTabs({ base, value }: { base: string; value: Range }) {
  return (
    <div
      role="tablist"
      className="flex rounded-xl border border-stone-200 bg-white p-1"
    >
      {RANGES.map((r) => (
        <Link
          key={r}
          role="tab"
          aria-selected={r === value}
          href={`${base}?range=${r}`}
          className={cn(
            "rounded-lg px-3 py-1.5 text-sm font-bold",
            r === value
              ? "bg-stone-900 text-white"
              : "text-stone-600 hover:bg-stone-100",
          )}
        >
          {r} يوم
        </Link>
      ))}
    </div>
  );
}
