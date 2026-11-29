import Link from "next/link";
import { getDictionary, getLocale } from "@/i18n/server";
import { SearchEmptyAnim } from "@/components/ui/animated-icons";

export async function NotFoundView() {
  const [t, locale] = await Promise.all([getDictionary(), getLocale()]);
  return (
    <main className="mx-auto max-w-xl px-4 py-20 text-center">
      <span className="inline-block text-stone-400">
        <SearchEmptyAnim size={72} />
      </span>
      <h1 className="mt-4 font-display text-3xl font-black">
        {t.notFound.title}
      </h1>
      <p className="mt-2 text-stone-600">{t.notFound.body}</p>
      <Link
        href={`/${locale}/tools`}
        className="mt-6 inline-flex h-12 items-center rounded-full bg-coral px-6 font-bold text-white"
      >
        {t.notFound.cta}
      </Link>
    </main>
  );
}
