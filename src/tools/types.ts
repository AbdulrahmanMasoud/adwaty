import type { ToolIconName } from "./icons";

export const CATEGORIES = [
  "pdf",
  "image",
  "convert",
  "media",
  "text",
  "dev",
  "calc",
  "daily",
] as const;
export type Category = (typeof CATEGORIES)[number];

export type ToolDef = {
  /** URL slug, e.g. /ar/compress-image */
  id: string;
  category: Category;
  icon: ToolIconName;
  /** live = usable now, soon = page exists with a "notify me" form */
  status: "live" | "soon";
  /** where the work happens */
  engine: "browser" | "server";
  /** build cost: e = easy in-browser, m = heavy in-browser library, s = needs a server or API */
  effort: "e" | "m" | "s";
  /** planned library, for the internal roadmap */
  lib?: string;
};

export type ToolText = { name: string; desc: string };
