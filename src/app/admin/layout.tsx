import type { Metadata } from "next";
import { Suspense, type ReactNode } from "react";
import { body, display } from "@/lib/fonts";
import "../globals.css";

export const metadata: Metadata = {
  title: { default: "لوحة أدواتي", template: "%s — لوحة أدواتي" },
  robots: { index: false, follow: false },
};

/** The dashboard is Arabic only and never cached: every page reads the session. */
export default function AdminLayout({ children }: { children: ReactNode }) {
  return (
    <html
      lang="ar"
      dir="rtl"
      className={`${display.variable} ${body.variable} bg-stone-50 antialiased`}
    >
      <body className="min-h-dvh bg-stone-50 font-sans text-stone-900">
        <Suspense
          fallback={<p className="p-8 text-center text-stone-500">بيحمّل…</p>}
        >
          {children}
        </Suspense>
      </body>
    </html>
  );
}
