import { JsonLd } from "@/lib/seo/json-ld";
import { SITE_URL, pageMeta, pageUrl } from "@/lib/site";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { ShieldCheck } from "lucide-react";
import { fill, formatNumber, intlLocale } from "@/i18n/format";
import { getDictionary, getLocale } from "@/i18n/server";
import { cn } from "@/lib/cn";
import {
  CATEGORY_STYLE,
  TOOLS,
  getTool,
  relatedTools,
  toolText,
} from "@/tools";
import { ToolIcon } from "@/tools/icons";
import { ClockAnim } from "@/components/ui/animated-icons";
import { ToolCard } from "@/components/tools/tool-card";
import { NotifyForm } from "@/components/tools/notify-form";
import { LiveTool } from "@/components/tools/live-tool";
import { CalcReport } from "@/components/tools/calc-report";
import { uiFor } from "@/tools/ui-strings";
import { dirOf } from "@/i18n/locales";
import { effectiveRulesFor } from "@/lib/rules-store";
import { RulesProvider } from "@/components/tools/rules-provider";
import { toolSettings } from "@/lib/tool-settings";

const RECORDERS = new Set([
  "voice-recorder",
  "screen-recorder",
  "webcam-recorder",
]);
/** Tools you type into, outside the text-like categories. */
const TYPED = new Set(["text-to-pdf", "markdown-to-pdf", "chart-maker"]);
/** File tools inside the text-like categories. */
const FILE_INPUT = new Set(["split-csv"]);

/**
 * Every tool page is prerendered whole from generateStaticParams, so there is
 * no URL-independent shell worth streaming first; let navigations wait for
 * the (already static) page instead of flagging params outside <Suspense>.
 */
export const instant = false;

export async function generateStaticParams() {
  return TOOLS.map((t) => ({ tool: t.id }));
}

export async function generateMetadata({
  params,
}: PageProps<"/[locale]/[tool]">): Promise<Metadata> {
  const { tool: id } = await params;
  const tool = getTool(id);
  if (!tool) return {};
  const locale = await getLocale();
  const text = toolText(locale, id);
  return {
    title: text.name,
    description: text.desc,
    ...pageMeta(locale, id, text.name, text.desc),
    // placeholder pages for unreleased tools: links are followed, the page isn't indexed
    ...(tool.status === "soon" && { robots: { index: false, follow: true } }),
  };
}

export default async function ToolPage({
  params,
}: PageProps<"/[locale]/[tool]">) {
  const { tool: id } = await params;
  const tool = getTool(id);
  if (!tool) notFound();

  const [t, locale, rules, settings] = await Promise.all([
    getDictionary(),
    getLocale(),
    effectiveRulesFor(id),
    toolSettings(),
  ]);
  const paused = settings[id]?.paused ?? false;
  const text = toolText(locale, tool.id);
  const style = CATEGORY_STYLE[tool.category];
  const steps = RECORDERS.has(tool.id)
    ? t.tool.stepsRecord
    : !FILE_INPUT.has(tool.id) &&
        (TYPED.has(tool.id) ||
          tool.category === "dev" ||
          tool.category === "text" ||
          tool.category === "calc" ||
          tool.category === "daily")
      ? t.tool.stepsText
      : t.tool.stepsFile;

  return (
    <main className="mx-auto max-w-5xl px-4 pt-6 pb-10">
      <JsonLd
        data={{
          "@context": "https://schema.org",
          "@graph": [
            {
              "@type": "WebApplication",
              name: text.name,
              description: text.desc,
              url: pageUrl(locale, tool.id),
              inLanguage: locale,
              applicationCategory: "UtilitiesApplication",
              operatingSystem: "Any (web browser)",
              isAccessibleForFree: true,
              offers: { "@type": "Offer", price: "0", priceCurrency: "USD" },
              publisher: { "@id": `${SITE_URL}/#org` },
            },
            {
              "@type": "BreadcrumbList",
              itemListElement: [
                {
                  "@type": "ListItem",
                  position: 1,
                  name: t.meta.siteName,
                  item: pageUrl(locale),
                },
                {
                  "@type": "ListItem",
                  position: 2,
                  name: t.categories[tool.category],
                  item: `${pageUrl(locale, "tools")}#${tool.category}`,
                },
                {
                  "@type": "ListItem",
                  position: 3,
                  name: text.name,
                  item: pageUrl(locale, tool.id),
                },
              ],
            },
          ],
        }}
      />
      <div className="flex items-center gap-4">
        <span
          className={cn(
            "grid size-14 shrink-0 place-items-center rounded-2xl",
            style.solid,
          )}
        >
          <ToolIcon name={tool.icon} className="size-7" />
        </span>
        <div>
          <h1 className="font-display text-3xl leading-tight font-black sm:text-4xl">
            {text.name}
          </h1>
          <p className="mt-1 text-stone-600">{text.desc}</p>
        </div>
      </div>

      {tool.status === "soon" ? (
        <section className="mt-8 rounded-[2rem] border-[3px] border-dashed border-stone-300 bg-white p-8 text-center sm:p-12">
          <span className="inline-block">
            <ClockAnim />
          </span>
          <p className="mt-3">
            <span className="inline-flex items-center gap-2 rounded-full bg-amber-50 px-4 py-1.5 text-sm font-bold text-amber-600">
              <span className="size-2 rounded-full bg-amber-400" />
              {t.tool.soonBadge}
            </span>
          </p>
          <h2 className="mt-4 font-display text-2xl font-bold">
            {t.tool.soonTitle}
          </h2>
          <p className="mx-auto mt-2 max-w-md text-stone-500">
            {t.tool.soonBody}
          </p>
          <NotifyForm toolId={tool.id} locale={locale} labels={t.tool} />
        </section>
      ) : paused ? (
        <section
          role="status"
          className="mt-8 rounded-[2rem] border-[3px] border-dashed border-amber-300 bg-amber-50 p-8 text-center sm:p-12"
        >
          <h2 className="font-display text-2xl font-bold">
            {t.tool.pausedTitle}
          </h2>
          <p className="mx-auto mt-2 max-w-md text-stone-600">
            {t.tool.pausedBody}
          </p>
        </section>
      ) : (
        <div data-tool-root>
          {/* only the values travel to the browser, not the page text */}
          <RulesProvider rules={rules.map((r) => ({ id: r.id, data: r.data }))}>
            <LiveTool
              id={tool.id}
              t={uiFor(t.toolUi, tool.id, tool.category)}
              ui={t.ui}
              locale={locale}
              rtl={dirOf(locale) === "rtl"}
            />
          </RulesProvider>
        </div>
      )}

      <section className="mt-12 grid gap-4 md:grid-cols-2">
        <div className="rounded-3xl border border-stone-200 bg-white p-6">
          <h2 className="font-display text-xl font-black">{t.tool.howTitle}</h2>
          <ol className="mt-4 space-y-3">
            {steps.map((s, i) => (
              <li key={s} className="flex items-center gap-3">
                <span className="grid size-9 shrink-0 place-items-center rounded-full bg-coral font-display font-bold text-white">
                  {formatNumber(locale, i + 1)}
                </span>
                {s}
              </li>
            ))}
          </ol>
        </div>
        <div className="rounded-3xl bg-ink p-6 text-white">
          <h2 className="flex items-center gap-2 font-display text-xl font-black">
            <ShieldCheck className="size-6 text-teal-400" aria-hidden="true" />
            {tool.engine === "server"
              ? t.tool.privacyServerTitle
              : t.tool.privacyTitle}
          </h2>
          <p className="mt-3 leading-7 text-stone-300">
            {tool.engine === "server"
              ? t.tool.privacyServer
              : t.tool.privacyBody}
          </p>
        </div>
      </section>

      {tool.status !== "soon" && rules.length > 0 && (
        <section
          id="method"
          className="mt-6 rounded-3xl border border-stone-200 bg-white p-6"
        >
          <h2 className="font-display text-xl font-black">
            {t.tool.methodTitle}
          </h2>
          {rules.map((r) => (
            <div key={r.id} className="mt-4">
              <ol className="list-decimal space-y-2 ps-5 leading-7 text-stone-700">
                {r.method[locale === "ar" ? "ar" : "en"].map((step) => (
                  <li key={step}>{step}</li>
                ))}
              </ol>
              <p className="mt-4 text-sm text-stone-500">
                {fill(t.tool.reviewedOn, {
                  date: new Intl.DateTimeFormat(intlLocale(locale), {
                    day: "numeric",
                    month: "long",
                    year: "numeric",
                    timeZone: "UTC",
                  }).format(new Date(`${r.reviewedAt}T00:00:00Z`)),
                })}
              </p>
              <p className="mt-2 text-sm font-bold">{t.tool.sourcesLabel}</p>
              <ul className="mt-1 space-y-1 text-sm">
                {r.sources.map((src) => (
                  <li key={src.url}>
                    <a
                      href={src.url}
                      target="_blank"
                      rel="noopener noreferrer nofollow"
                      dir="auto"
                      className="text-teal-700 underline underline-offset-2 hover:text-teal-900"
                    >
                      {src.title}
                    </a>
                  </li>
                ))}
              </ul>
            </div>
          ))}
          <p className="mt-5 text-stone-600">{t.tool.reportLead}</p>
          <CalcReport toolId={tool.id} locale={locale} t={t.tool} />
        </section>
      )}

      <section className="mt-12">
        <h2 className="font-display text-2xl font-black">{t.tool.related}</h2>
        <div className="mt-4 grid grid-cols-2 gap-3 lg:grid-cols-4">
          {relatedTools(tool).map((r) => (
            <ToolCard
              key={r.id}
              tool={{ ...r, ...toolText(locale, r.id) }}
              locale={locale}
              soonLabel={t.tools.soon}
              liveLabel={t.tools.liveNow}
            />
          ))}
        </div>
      </section>
    </main>
  );
}
