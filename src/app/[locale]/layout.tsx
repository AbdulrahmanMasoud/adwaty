import { SITE_URL } from "@/lib/site";
import type { Metadata, Viewport } from "next";
import { body, display } from "@/lib/fonts";
import { Analytics } from "@/components/analytics";
import { LOCALE_CODES, dirOf } from "@/i18n/locales";
import { getDictionary, getLocale } from "@/i18n/server";
import { Footer } from "@/components/layout/footer";
import { Header } from "@/components/layout/header";
import { ToastProvider } from "@/components/ui/toast";
import "../globals.css";

export async function generateStaticParams() {
  return LOCALE_CODES.map((locale) => ({ locale }));
}

export async function generateMetadata(): Promise<Metadata> {
  const t = await getDictionary();
  return {
    title: { default: t.meta.title, template: `%s — ${t.meta.siteName}` },
    description: t.meta.description,
    applicationName: t.meta.siteName,
    metadataBase: new URL(SITE_URL),
    openGraph: { siteName: t.meta.siteName },
  };
}

export const viewport: Viewport = {
  themeColor: "#fff7ee",
  width: "device-width",
  initialScale: 1,
};

export default async function LocaleLayout({
  children,
}: LayoutProps<"/[locale]">) {
  const [locale, t] = await Promise.all([getLocale(), getDictionary()]);
  return (
    <html
      lang={locale}
      dir={dirOf(locale)}
      className={`${display.variable} ${body.variable} antialiased`}
    >
      <body className="flex min-h-dvh flex-col font-sans">
        <ToastProvider closeLabel={t.ui.close}>
          <Header />
          <div className="flex-1">{children}</div>
          <Footer />
        </ToastProvider>
        <Analytics />
      </body>
    </html>
  );
}
