import type { Locale } from "@/i18n/locales";
import { TOOLS } from "./registry";
import ar from "./text/ar.json";
import en from "./text/en.json";
import {
  CATEGORIES,
  type Category,
  type ToolDef,
  type ToolText,
} from "./types";

export { TOOLS, CATEGORIES };
export type { Category, ToolDef, ToolText };

const TEXT: Record<Locale, Record<string, ToolText>> = { ar, en };

export function getTool(id: string): ToolDef | undefined {
  return TOOLS.find((t) => t.id === id);
}

export function toolText(locale: Locale, id: string): ToolText {
  return TEXT[locale][id] ?? TEXT.en[id];
}

/** Live tools first, then planned ones, keeping registry order. */
export function sortForDisplay(list: readonly ToolDef[]): ToolDef[] {
  return [...list].sort(
    (a, b) => Number(a.status === "soon") - Number(b.status === "soon"),
  );
}

export function toolsIn(category: Category) {
  return sortForDisplay(TOOLS.filter((t) => t.category === category));
}

/** Same-category tools for internal linking at the bottom of a tool page. */
export function relatedTools(tool: ToolDef, count = 4) {
  return toolsIn(tool.category)
    .filter((t) => t.id !== tool.id)
    .slice(0, count);
}

export const liveTools = () => TOOLS.filter((t) => t.status === "live");

/** Tailwind classes per category: solid tile and soft badge. */
export const CATEGORY_STYLE: Record<
  Category,
  { solid: string; soft: string; text: string }
> = {
  pdf: {
    solid: "bg-red-500 text-white",
    soft: "bg-red-50 text-red-500",
    text: "text-red-500",
  },
  image: {
    solid: "bg-teal-500 text-white",
    soft: "bg-teal-50 text-teal-600",
    text: "text-teal-600",
  },
  convert: {
    solid: "bg-amber-400 text-ink",
    soft: "bg-amber-50 text-amber-600",
    text: "text-amber-600",
  },
  media: {
    solid: "bg-pink-500 text-white",
    soft: "bg-pink-50 text-pink-600",
    text: "text-pink-600",
  },
  text: {
    solid: "bg-sky-500 text-white",
    soft: "bg-sky-50 text-sky-600",
    text: "text-sky-600",
  },
  dev: {
    solid: "bg-violet-600 text-white",
    soft: "bg-violet-50 text-violet-600",
    text: "text-violet-600",
  },
  calc: {
    solid: "bg-indigo-500 text-white",
    soft: "bg-indigo-50 text-indigo-600",
    text: "text-indigo-600",
  },
  daily: {
    solid: "bg-emerald-600 text-white",
    soft: "bg-emerald-50 text-emerald-700",
    text: "text-emerald-700",
  },
};

export const CATEGORY_ICON = {
  pdf: "FileText",
  image: "Image",
  convert: "RefreshCw",
  media: "Video",
  text: "Languages",
  dev: "Code",
  calc: "Calculator",
  daily: "Moon",
} as const satisfies Record<Category, string>;
