import { pageMeta } from "@/lib/site";
import type { Metadata } from "next";
import { fill, formatNumber } from "@/i18n/format";
import { getDictionary, getLocale } from "@/i18n/server";
import { CATEGORIES, TOOLS, liveTools, toolText, toolsIn } from "@/tools";
import { ToolsExplorer } from "@/components/tools/tools-explorer";

export async function generateMetadata(): Promise<Metadata> {
  const [t, locale] = await Promise.all([getDictionary(), getLocale()]);
  return {
    title: t.tools.title,
    ...pageMeta(locale, "tools", t.tools.title, t.meta.description),
  };
}

export default async function ToolsPage() {
  const [t, locale] = await Promise.all([getDictionary(), getLocale()]);
  const live = liveTools().length;

  const groups = CATEGORIES.map((category) => ({
    category,
    tools: toolsIn(category).map((tool) => ({
      id: tool.id,
      category: tool.category,
      icon: tool.icon,
      status: tool.status,
      ...toolText(locale, tool.id),
    })),
  }));

  return (
    <main className="mx-auto max-w-6xl px-4 pt-8 pb-10 sm:px-6">
      <h1 className="font-display text-3xl font-black sm:text-4xl">
        {t.tools.title}
      </h1>
      <p className="mt-2 flex items-center gap-2 text-stone-600">
        <span className="live-dot size-2 rounded-full bg-teal-500" />
        {fill(t.tools.summary, {
          live: formatNumber(locale, live),
          soon: formatNumber(locale, TOOLS.length - live),
        })}
      </p>
      <ToolsExplorer
        locale={locale}
        groups={groups}
        categoryNames={t.categories}
        labels={t.tools}
      />
    </main>
  );
}
