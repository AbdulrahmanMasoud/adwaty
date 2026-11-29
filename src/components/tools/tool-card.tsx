import Link from "next/link";
import type { Locale } from "@/i18n/locales";
import { cn } from "@/lib/cn";
import { CATEGORY_STYLE, type ToolDef } from "@/tools";
import { ToolIcon } from "@/tools/icons";

export type ToolCardData = Pick<
  ToolDef,
  "id" | "category" | "icon" | "status"
> & { name: string; desc: string };

export function ToolCard({
  tool,
  locale,
  soonLabel,
  liveLabel,
  className,
}: {
  tool: ToolCardData;
  locale: Locale;
  soonLabel: string;
  liveLabel: string;
  className?: string;
}) {
  const style = CATEGORY_STYLE[tool.category];
  return (
    <Link
      href={`/${locale}/${tool.id}`}
      data-category={tool.category}
      className={cn(
        "wiggle-on-hover relative flex flex-col rounded-2xl border border-stone-200 bg-white p-4 transition hover:-translate-y-0.5 hover:border-ink active:bg-stone-50",
        className,
      )}
    >
      {tool.status === "soon" ? (
        <span className="absolute end-3 top-3 rounded-full bg-stone-100 px-2 py-0.5 text-[11px] font-bold text-stone-500">
          {soonLabel}
        </span>
      ) : (
        <span
          className="live-dot absolute end-3 top-3 size-2 rounded-full bg-teal-500"
          title={liveLabel}
        />
      )}
      <span
        className={cn("grid size-11 place-items-center rounded-xl", style.soft)}
      >
        <ToolIcon name={tool.icon} className="size-5" />
      </span>
      <h3 className="mt-3 text-[15px] font-bold">{tool.name}</h3>
      <p className="mt-0.5 text-[13px] leading-5 text-stone-500">{tool.desc}</p>
    </Link>
  );
}
