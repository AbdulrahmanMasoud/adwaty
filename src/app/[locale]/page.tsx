import type { Metadata } from "next";
import Link from "next/link";
import { JsonLd } from "@/lib/seo/json-ld";
import { SITE_URL, pageMeta, pageUrl } from "@/lib/site";
import {
  ArrowLeft,
  ArrowRight,
  ChevronLeft,
  ChevronRight,
  Lock,
  ShieldCheck,
} from "lucide-react";
import { dirOf } from "@/i18n/locales";
import { fill, formatNumber } from "@/i18n/format";
import { getDictionary, getLocale } from "@/i18n/server";
import { cn } from "@/lib/cn";
import {
  CATEGORIES,
  CATEGORY_ICON,
  CATEGORY_STYLE,
  TOOLS,
  getTool,
  liveTools,
  toolText,
  toolsIn,
} from "@/tools";
import { ToolIcon } from "@/tools/icons";
import { SmartDropzone } from "@/components/tools/smart-dropzone";
import { SUGGESTED_IDS } from "@/tools/suggest";

const POPULAR = ["compress-image", "merge-pdf", "images-to-pdf", "qr"] as const;
const POPULAR_STYLE = [
  "bg-violet-600 text-white",
  "bg-red-500 text-white",
  "bg-amber-400 text-ink",
  "bg-teal-500 text-white",
];

export async function generateMetadata(): Promise<Metadata> {
  const [t, locale] = await Promise.all([getDictionary(), getLocale()]);
  return pageMeta(locale, "", t.meta.title, t.meta.description);
}

export default async function HomePage() {
  const [t, locale] = await Promise.all([getDictionary(), getLocale()]);
  const rtl = dirOf(locale) === "rtl";
  const Forward = rtl ? ArrowLeft : ArrowRight;
  const Chevron = rtl ? ChevronLeft : ChevronRight;
  const total = formatNumber(locale, TOOLS.length);
  const suggestTools = Object.fromEntries(
    SUGGESTED_IDS.map((id) => {
      const tool = getTool(id)!;
      return [
        id,
        {
          name: toolText(locale, id).name,
          icon: tool.icon,
          soon: tool.status === "soon",
        },
      ];
    }),
  );

  return (
    <main>
      <JsonLd
        data={{
          "@context": "https://schema.org",
          "@graph": [
            {
              "@type": "Organization",
              "@id": `${SITE_URL}/#org`,
              name: t.meta.siteName,
              url: SITE_URL,
              logo: `${SITE_URL}/icon.svg`,
            },
            {
              "@type": "WebSite",
              "@id": `${pageUrl(locale)}#website`,
              name: t.meta.siteName,
              url: pageUrl(locale),
              description: t.meta.description,
              inLanguage: locale,
              publisher: { "@id": `${SITE_URL}/#org` },
            },
          ],
        }}
      />
      {/* Hero */}
      <section className="relative isolate overflow-hidden">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 -z-10"
        >
          <div className="absolute -start-32 -top-40 size-[520px] rounded-full bg-coral/25 blur-[100px]" />
          <div className="absolute -end-40 top-10 size-[480px] rounded-full bg-amber-300/40 blur-[100px]" />
          <div className="absolute start-[30%] top-[420px] size-[420px] rounded-full bg-teal-300/30 blur-[100px]" />
          <div className="absolute inset-0 [mask-image:radial-gradient(ellipse_70%_60%_at_50%_40%,#000_25%,transparent_75%)] bg-[radial-gradient(#1c191726_1.2px,transparent_1.2px)] bg-[length:24px_24px]" />
        </div>

        <div className="mx-auto max-w-5xl px-4 pt-10 pb-16 text-center sm:px-6 sm:pt-14">
          <span className="inline-flex items-center gap-2 rounded-full border border-stone-200 bg-white px-3 py-1.5 text-sm font-semibold text-stone-600">
            <span className="live-dot size-2 rounded-full bg-teal-500" />
            {t.home.badge}
          </span>
          <h1 className="mt-6 font-display text-4xl leading-[1.4] font-black sm:text-6xl lg:text-7xl">
            {t.home.title}
            <br />
            <span className="text-coral">{t.home.titleAccent}</span>
          </h1>
          <p className="mx-auto mt-6 max-w-2xl text-lg leading-8 text-stone-600 sm:text-xl">
            {t.home.subtitle}
          </p>

          <SmartDropzone
            locale={locale}
            tools={suggestTools}
            labels={{
              chooseFile: t.homeSections.chooseFile,
              dropHint: t.homeSections.dropHint,
              whatNext: t.toolUi.suggest.whatNext,
              multi: t.toolUi.suggest.multi,
              soon: t.tools.soon,
            }}
          />
          <p className="mt-5 inline-flex items-center gap-1.5 text-sm text-stone-500">
            <Lock className="size-4 text-teal-600" aria-hidden="true" />{" "}
            {t.homeSections.privacyLine}
          </p>
        </div>
      </section>

      {/* Popular */}
      <section className="mx-auto max-w-7xl px-4 pb-16 sm:px-6">
        <div className="flex items-end justify-between gap-4">
          <h2 className="font-display text-3xl font-black sm:text-4xl">
            {t.homeSections.popular}
          </h2>
          <Link
            href={`/${locale}/tools`}
            className="inline-flex items-center gap-1 font-bold whitespace-nowrap text-coral hover:underline"
          >
            {fill(t.homeSections.seeAll, { n: total })}{" "}
            <Forward className="size-4" aria-hidden="true" />
          </Link>
        </div>
        <div className="mt-8 grid grid-cols-2 gap-3 sm:gap-5 lg:grid-cols-4">
          {POPULAR.map((id, i) => {
            const tool = getTool(id)!;
            const text = toolText(locale, id);
            return (
              <Link
                key={id}
                href={`/${locale}/${id}`}
                className={cn(
                  "wiggle-on-hover flex min-h-[170px] flex-col rounded-[1.75rem] p-5 transition hover:-rotate-1 sm:min-h-[220px] sm:p-6",
                  POPULAR_STYLE[i],
                )}
              >
                <span className="grid size-12 place-items-center rounded-2xl bg-white/20 sm:size-14">
                  <ToolIcon name={tool.icon} className="size-6" />
                </span>
                <h3 className="mt-auto font-display text-xl font-bold sm:text-2xl">
                  {text.name}
                </h3>
                <p className="mt-1 text-sm opacity-85">{text.desc}</p>
              </Link>
            );
          })}
        </div>
      </section>

      {/* By category */}
      <section className="mx-auto max-w-7xl px-4 pb-16 sm:px-6">
        <h2 className="text-center font-display text-3xl font-black sm:text-4xl">
          {t.homeSections.byCategory}
        </h2>
        <div className="mt-10 grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
          {CATEGORIES.map((category) => {
            const style = CATEGORY_STYLE[category];
            const list = toolsIn(category).slice(0, 5);
            return (
              <div
                key={category}
                className="rounded-3xl border border-stone-200 bg-white p-6"
              >
                <Link
                  href={`/${locale}/tools#${category}`}
                  className="flex items-center gap-3"
                >
                  <span
                    className={cn(
                      "grid size-10 place-items-center rounded-xl",
                      style.solid,
                    )}
                  >
                    <ToolIcon
                      name={CATEGORY_ICON[category]}
                      className="size-5"
                    />
                  </span>
                  <h3 className="font-display text-xl font-bold">
                    {t.categories[category]}
                  </h3>
                </Link>
                <ul className="mt-4 space-y-1 font-medium">
                  {list.map((tool) => (
                    <li key={tool.id}>
                      <Link
                        href={`/${locale}/${tool.id}`}
                        className="-mx-3 flex h-10 items-center justify-between gap-2 rounded-xl px-3 hover:bg-stone-50"
                      >
                        <span className="truncate">
                          {toolText(locale, tool.id).name}
                        </span>
                        {tool.status === "soon" ? (
                          <span className="shrink-0 rounded-full bg-stone-100 px-2 py-0.5 text-[11px] font-bold text-stone-500">
                            {t.tools.soon}
                          </span>
                        ) : (
                          <Chevron
                            className="size-4 shrink-0 text-stone-300"
                            aria-hidden="true"
                          />
                        )}
                      </Link>
                    </li>
                  ))}
                </ul>
              </div>
            );
          })}
        </div>
      </section>

      {/* Steps + trust */}
      <section className="mx-auto grid max-w-7xl gap-5 px-4 sm:px-6 lg:grid-cols-2">
        <div className="rounded-[2rem] border border-stone-200 bg-white p-6 sm:p-8">
          <h2 className="font-display text-2xl font-black">
            {t.homeSections.stepsTitle}
          </h2>
          <ol className="mt-5 divide-y divide-stone-100">
            {t.homeSections.steps.map(([title, body], i) => (
              <li key={title} className="flex items-center gap-4 py-4">
                <span className="grid size-11 shrink-0 place-items-center rounded-full bg-coral font-display text-lg font-bold text-white">
                  {formatNumber(locale, i + 1)}
                </span>
                <div>
                  <p className="font-bold">{title}</p>
                  <p className="text-sm text-stone-500">{body}</p>
                </div>
              </li>
            ))}
          </ol>
        </div>
        <div className="rounded-[2rem] bg-ink p-6 text-white sm:p-8">
          <h2 className="flex items-center gap-3 font-display text-2xl font-black">
            <span className="grid size-11 place-items-center rounded-2xl bg-teal-500/20 text-teal-400">
              <ShieldCheck className="size-6" aria-hidden="true" />
            </span>
            {t.homeSections.trustTitle}
          </h2>
          <p className="mt-4 leading-8 text-stone-300">
            {t.homeSections.trustBody}
          </p>
          <dl className="mt-6 grid grid-cols-3 gap-2 text-center">
            {[
              [
                formatNumber(locale, liveTools().length),
                t.homeSections.trustLive,
              ],
              [formatNumber(locale, 0), t.homeSections.trustUpload],
              [formatNumber(locale, 0), t.homeSections.trustSignup],
            ].map(([value, label]) => (
              <div
                key={label}
                className="flex flex-col-reverse rounded-2xl bg-white/5 px-2 py-4"
              >
                <dt className="mt-1 text-xs text-stone-400">{label}</dt>
                <dd className="font-display text-2xl font-black">{value}</dd>
              </div>
            ))}
          </dl>
        </div>
      </section>
    </main>
  );
}
