import { getDictionary } from "@/i18n/server";

export default async function HomePage() {
  const t = await getDictionary();

  return (
    <main className="mx-auto max-w-3xl px-4 py-16 text-center">
      <span className="inline-flex items-center gap-2 rounded-full border border-stone-200 bg-white px-3 py-1.5 text-sm font-semibold text-stone-600">
        <span className="live-dot size-2 rounded-full bg-teal-500" />
        {t.home.badge}
      </span>
      <h1 className="mt-6 font-display text-4xl leading-[1.4] font-black sm:text-6xl">
        {t.home.title}
        <br />
        <span className="text-coral">{t.home.titleAccent}</span>
      </h1>
      <p className="mx-auto mt-6 max-w-2xl text-lg leading-8 text-stone-600">
        {t.home.subtitle}
      </p>
    </main>
  );
}
