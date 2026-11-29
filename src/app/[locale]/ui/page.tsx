import type { Metadata } from "next";
import { getDictionary } from "@/i18n/server";
import { Showcase } from "./showcase";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getDictionary();
  return { title: t.showcase.title, robots: { index: false, follow: false } };
}

/** Internal page: every UI control in one place, for design review. */
export default async function UiPage() {
  const t = await getDictionary();
  return (
    <main className="mx-auto max-w-5xl px-4 py-10">
      <h1 className="font-display text-3xl font-black sm:text-4xl">
        {t.showcase.title}
      </h1>
      <p className="mt-2 text-stone-600">{t.showcase.intro}</p>
      <Showcase t={t.showcase} ui={t.ui} />
    </main>
  );
}
