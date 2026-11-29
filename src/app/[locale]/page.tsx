import Link from "next/link";
import { LOCALES } from "@/i18n/locales";
import { format, getDictionary, getLocale } from "@/i18n/server";
import { currentYear } from "@/lib/build-info";

export default async function HomePage() {
  const [t, locale, year] = await Promise.all([getDictionary(), getLocale(), currentYear()]);

  return (
    <main className="mx-auto max-w-3xl px-4 py-16 text-center">
      <span className="inline-flex items-center gap-2 rounded-full border border-stone-200 bg-white px-3 py-1.5 text-sm font-semibold text-stone-600">
        <span className="size-2 rounded-full bg-teal-500" />
        {t.home.badge}
      </span>
      <h1 className="mt-6 font-display text-4xl leading-[1.4] font-black sm:text-6xl">
        {t.home.title}
        <br />
        <span className="text-coral">{t.home.titleAccent}</span>
      </h1>
      <p className="mx-auto mt-6 max-w-2xl text-lg leading-8 text-stone-600">{t.home.subtitle}</p>

      <nav aria-label={t.nav.language} className="mt-10 flex justify-center gap-2">
        {LOCALES.map((l) => (
          <Link
            key={l.code}
            href={`/${l.code}`}
            hrefLang={l.code}
            lang={l.code}
            aria-current={l.code === locale ? "page" : undefined}
            className="rounded-full border border-stone-200 bg-white px-4 py-2 font-bold aria-[current=page]:bg-ink aria-[current=page]:text-white"
          >
            {l.name}
          </Link>
        ))}
      </nav>

      <p className="mt-16 text-sm text-stone-500">
        {format(t.footer.rights, { year })}
      </p>
    </main>
  );
}
