"use client";

import { useMemo, useState, useSyncExternalStore } from "react";
import { Search } from "lucide-react";
import type { Locale } from "@/i18n/locales";
import { fill, formatNumber } from "@/i18n/format";
import { cn } from "@/lib/cn";
import { CATEGORY_ICON, CATEGORY_STYLE, type Category } from "@/tools";
import { ToolIcon } from "@/tools/icons";
import { SearchEmptyAnim } from "@/components/ui/animated-icons";
import { ToolCard, type ToolCardData } from "./tool-card";

type Labels = {
  searchPlaceholder: string;
  all: string;
  count: string;
  soon: string;
  liveNow: string;
  noResults: string;
  noResultsHint: string;
};

/** Normalises Arabic so "أداة" matches "اداة" and diacritics are ignored. */
function normalize(s: string) {
  return s
    .toLowerCase()
    .replace(/[ً-ْـ]/g, "")
    .replace(/[أإآ]/g, "ا")
    .replace(/ى/g, "ي")
    .replace(/ة/g, "ه");
}

function subscribeHash(cb: () => void) {
  window.addEventListener("hashchange", cb);
  return () => window.removeEventListener("hashchange", cb);
}

export function ToolsExplorer({
  locale,
  groups,
  categoryNames,
  labels,
}: {
  locale: Locale;
  groups: { category: Category; tools: ToolCardData[] }[];
  categoryNames: Record<Category, string>;
  labels: Labels;
}) {
  const [query, setQuery] = useState("");
  // The category filter lives in the URL hash (#pdf) so it can be linked to
  const hash = useSyncExternalStore(
    subscribeHash,
    () => window.location.hash.slice(1),
    () => "",
  );
  const active = groups.some((g) => g.category === hash)
    ? (hash as Category)
    : "all";

  const setCategory = (c: Category | "all") => {
    const url = c === "all" ? window.location.pathname : `#${c}`;
    history.replaceState(null, "", url);
    window.dispatchEvent(new HashChangeEvent("hashchange"));
  };

  const visible = useMemo(() => {
    const q = normalize(query.trim());
    return groups
      .filter((g) => active === "all" || g.category === active)
      .map((g) => ({
        ...g,
        tools: q
          ? g.tools.filter((t) => normalize(`${t.name} ${t.desc}`).includes(q))
          : g.tools,
      }))
      .filter((g) => g.tools.length > 0);
  }, [groups, active, query]);

  const chip = (on: boolean) =>
    cn(
      "inline-flex h-11 shrink-0 items-center gap-2 rounded-full px-4 font-bold transition",
      on
        ? "bg-ink text-white"
        : "border border-stone-200 bg-white hover:border-stone-300",
    );

  return (
    <>
      <div className="mt-6 flex h-14 items-center gap-3 rounded-2xl border border-stone-200 bg-white px-4 focus-within:border-coral focus-within:ring-4 focus-within:ring-coral/10">
        <Search className="size-5 text-stone-400" aria-hidden="true" />
        <input
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder={labels.searchPlaceholder}
          aria-label={labels.searchPlaceholder}
          className="flex-1 bg-transparent text-base outline-none placeholder:text-stone-400"
        />
      </div>

      <div className="mt-4 flex gap-2 overflow-x-auto pb-1 [scrollbar-width:none] md:flex-wrap md:overflow-visible">
        <button
          type="button"
          className={chip(active === "all")}
          onClick={() => setCategory("all")}
        >
          {labels.all}
        </button>
        {groups.map((g) => (
          <button
            key={g.category}
            type="button"
            className={chip(active === g.category)}
            onClick={() => setCategory(g.category)}
          >
            <span
              className={
                active === g.category ? "" : CATEGORY_STYLE[g.category].text
              }
            >
              <ToolIcon name={CATEGORY_ICON[g.category]} className="size-4" />
            </span>
            {categoryNames[g.category]}
            <span className="text-xs opacity-60">
              {formatNumber(locale, g.tools.length)}
            </span>
          </button>
        ))}
      </div>

      {visible.map((g) => (
        <section
          key={g.category}
          id={`section-${g.category}`}
          className="mt-10"
        >
          <h2 className="flex items-center gap-3 font-display text-2xl font-black">
            <span
              className={cn(
                "grid size-10 place-items-center rounded-xl",
                CATEGORY_STYLE[g.category].solid,
              )}
            >
              <ToolIcon name={CATEGORY_ICON[g.category]} className="size-5" />
            </span>
            {categoryNames[g.category]}
            <span className="text-sm font-bold text-stone-400">
              {fill(labels.count, { n: formatNumber(locale, g.tools.length) })}
            </span>
          </h2>
          <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
            {g.tools.map((t) => (
              <ToolCard
                key={t.id}
                tool={t}
                locale={locale}
                soonLabel={labels.soon}
                liveLabel={labels.liveNow}
              />
            ))}
          </div>
        </section>
      ))}

      {visible.length === 0 && (
        <div className="mt-10 rounded-3xl border-2 border-dashed border-stone-300 p-10 text-center text-stone-400">
          <span className="inline-block">
            <SearchEmptyAnim />
          </span>
          <p className="mt-3 font-bold text-ink">{labels.noResults}</p>
          <p className="mt-1 text-sm text-stone-500">{labels.noResultsHint}</p>
        </div>
      )}
    </>
  );
}
