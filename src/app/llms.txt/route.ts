import { DEFAULT_LOCALE } from "@/i18n/locales";
import { pageUrl } from "@/lib/site";
import { CATEGORIES, toolText, toolsIn } from "@/tools";
import en from "@/i18n/dictionaries/en.json";

/**
 * llms.txt: a plain summary of the site for AI assistants and answer engines.
 * Generated from the registry so it never drifts from the real pages.
 */
export async function GET() {
  const lines = [
    `# ${en.meta.siteName} (أدواتي)`,
    "",
    `> ${en.meta.description}`,
    "",
    "Available in Arabic (/ar) and English (/en). Browser tools process files locally; nothing is uploaded.",
    "",
  ];
  for (const c of CATEGORIES) {
    lines.push(`## ${en.categories[c]}`, "");
    for (const t of toolsIn(c)) {
      const text = toolText(DEFAULT_LOCALE, t.id);
      const status = t.status === "live" ? "" : " (coming soon)";
      lines.push(
        `- [${text.name}](${pageUrl(DEFAULT_LOCALE, t.id)}): ${text.desc}${status}`,
      );
    }
    lines.push("");
  }
  return new Response(lines.join("\n"), {
    headers: {
      "content-type": "text/plain; charset=utf-8",
      "cache-control": "public, max-age=3600",
    },
  });
}
