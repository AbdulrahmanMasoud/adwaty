import Link from "next/link";
import { Sparkles } from "lucide-react";
import type { Locale } from "@/i18n/locales";

export function Logo({
  locale,
  name,
  small = false,
}: {
  locale: Locale;
  name: string;
  small?: boolean;
}) {
  return (
    <Link href={`/${locale}`} className="logo-mark flex items-center gap-2">
      <span
        className={`grid -rotate-8 place-items-center rounded-full bg-coral text-white ${small ? "size-8" : "size-10"}`}
      >
        <Sparkles className={small ? "size-4" : "size-5"} strokeWidth={2.4} />
      </span>
      <span
        className={`font-display font-black ${small ? "text-lg" : "text-2xl"}`}
      >
        {name}
      </span>
    </Link>
  );
}
