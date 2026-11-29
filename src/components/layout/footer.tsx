import { format, getDictionary, getLocale } from "@/i18n/server";
import { currentYear } from "@/lib/build-info";
import { LanguageSwitcher } from "./language-switcher";
import { Logo } from "./logo";
import { SoonButton } from "./soon-button";

export async function Footer() {
  const [t, locale, year] = await Promise.all([
    getDictionary(),
    getLocale(),
    currentYear(),
  ]);
  const soon = { title: t.ui.soonTitle, message: t.ui.soonPage };
  return (
    <footer className="mt-20 border-t border-stone-200">
      <div className="mx-auto flex max-w-7xl flex-col items-center justify-between gap-5 px-4 py-8 text-sm text-stone-500 sm:px-6 md:flex-row">
        <Logo locale={locale} name={t.meta.siteName} small />
        <div className="flex flex-wrap justify-center gap-6">
          <SoonButton {...soon} className="hover:text-ink">
            {t.footer.privacy}
          </SoonButton>
          <SoonButton {...soon} className="hover:text-ink">
            {t.footer.terms}
          </SoonButton>
          <SoonButton {...soon} className="hover:text-ink">
            {t.footer.contact}
          </SoonButton>
        </div>
        <LanguageSwitcher current={locale} label={t.nav.language} />
        <p>{format(t.footer.rights, { year })}</p>
      </div>
    </footer>
  );
}
