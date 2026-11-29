import Link from "next/link";
import { House, LayoutGrid } from "lucide-react";
import { formatNumber } from "@/i18n/format";
import { CATEGORIES, CATEGORY_ICON, CATEGORY_STYLE, TOOLS } from "@/tools";
import { ToolIcon } from "@/tools/icons";
import { cn } from "@/lib/cn";
import { getDictionary, getLocale } from "@/i18n/server";
import { LanguageSwitcher } from "./language-switcher";
import { Logo } from "./logo";
import { MobileMenu } from "./mobile-menu";
import { SoonButton } from "./soon-button";

export async function Header() {
  const [t, locale] = await Promise.all([getDictionary(), getLocale()]);
  const soon = { title: t.ui.soonTitle, message: t.ui.soonPage };

  return (
    <header className="sticky top-0 z-30 border-b border-stone-200/70 bg-cream/90 backdrop-blur">
      <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-3 px-4 sm:px-6">
        <Logo locale={locale} name={t.meta.siteName} />

        <nav className="hidden items-center gap-1 rounded-full border border-stone-200 bg-white p-1.5 text-[15px] font-medium md:flex">
          <Link
            href={`/${locale}/tools`}
            className="inline-flex h-9 items-center rounded-full px-4 hover:bg-stone-100"
          >
            {t.nav.allTools}
          </Link>
        </nav>

        <div className="flex items-center gap-2">
          <SoonButton
            {...soon}
            className="hidden h-11 items-center rounded-full px-5 font-bold hover:bg-white sm:inline-flex"
          >
            {t.nav.login}
          </SoonButton>
          <SoonButton
            {...soon}
            className="hidden h-11 items-center rounded-full bg-ink px-5 font-bold text-white hover:bg-stone-800 md:inline-flex"
          >
            {t.nav.signup}
          </SoonButton>

          <MobileMenu
            className="md:hidden"
            openLabel={t.ui.openMenu}
            closeLabel={t.ui.closeMenu}
            header={<Logo locale={locale} name={t.meta.siteName} />}
          >
            <ul className="mt-4 space-y-1">
              <li className="drawer-item">
                <Link
                  href={`/${locale}`}
                  className="flex h-12 items-center gap-3 rounded-xl px-3 font-bold hover:bg-white"
                >
                  <House className="size-5 text-stone-500" /> {t.ui.home}
                </Link>
              </li>
              <li className="drawer-item" style={{ animationDelay: "40ms" }}>
                <Link
                  href={`/${locale}/tools`}
                  className="flex h-12 items-center gap-3 rounded-xl px-3 font-bold hover:bg-white"
                >
                  <LayoutGrid className="size-5 text-stone-500" />{" "}
                  {t.nav.allTools}
                </Link>
              </li>
            </ul>
            <ul className="mt-4 grid grid-cols-2 gap-2">
              {CATEGORIES.map((c, i) => (
                <li
                  key={c}
                  className="drawer-item"
                  style={{ animationDelay: `${60 + i * 25}ms` }}
                >
                  <Link
                    href={`/${locale}/tools#${c}`}
                    className="flex h-14 items-center gap-2 rounded-2xl border border-stone-200 bg-white px-3 active:bg-stone-50"
                  >
                    <span
                      className={cn(
                        "grid size-9 shrink-0 place-items-center rounded-xl",
                        CATEGORY_STYLE[c].soft,
                      )}
                    >
                      <ToolIcon name={CATEGORY_ICON[c]} className="size-4" />
                    </span>
                    <span className="min-w-0">
                      <b className="block text-[13px] leading-5">
                        {t.categories[c]}
                      </b>
                      <span className="text-[11px] text-stone-500">
                        {formatNumber(
                          locale,
                          TOOLS.filter((x) => x.category === c).length,
                        )}
                      </span>
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
            <p
              className="drawer-item mt-6 mb-2 text-sm font-bold text-stone-500"
              style={{ animationDelay: "80ms" }}
            >
              {t.nav.language}
            </p>
            <LanguageSwitcher
              current={locale}
              label={t.nav.language}
              className="drawer-item"
            />
            <div
              className="drawer-item mt-8 grid grid-cols-2 gap-2"
              style={{ animationDelay: "120ms" }}
            >
              <SoonButton
                {...soon}
                className="h-12 rounded-full border border-stone-200 bg-white font-bold"
              >
                {t.nav.login}
              </SoonButton>
              <SoonButton
                {...soon}
                className="h-12 rounded-full bg-ink font-bold text-white"
              >
                {t.nav.signup}
              </SoonButton>
            </div>
          </MobileMenu>
        </div>
      </div>
    </header>
  );
}
