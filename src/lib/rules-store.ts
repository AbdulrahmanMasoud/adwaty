import "server-only";
import { cacheLife, cacheTag } from "next/cache";
import { ALL_RULES, type RuleSet } from "@/data/rules";

/** Tag of everything derived from rule overrides; updateTag("rules") on save. */
export const RULES_TAG = "rules";

/** Give up quickly when the DB isn't there (e.g. during `next build`). */
function withTimeout<T>(p: Promise<T>, ms: number) {
  return Promise.race([
    p,
    new Promise<never>((_, reject) =>
      setTimeout(() => reject(new Error("timeout")), ms),
    ),
  ]);
}

async function overrides(): Promise<Record<string, RuleSet>> {
  "use cache";
  cacheTag(RULES_TAG);
  // a minute at most behind the DB even without a tag refresh
  cacheLife("minutes");
  if (!process.env.DATABASE_URL) return {};
  try {
    const { getDb, schema } = await import("@/lib/db");
    const rows = await withTimeout(
      getDb().db.select().from(schema.ruleOverrides),
      3000,
    );
    return Object.fromEntries(
      rows.map((r) => [r.ruleId, r.rule as unknown as RuleSet]),
    );
  } catch (e) {
    console.error("[rules] overrides unavailable, using files:", e);
    return {};
  }
}

export type EffectiveRule = RuleSet & { edited: boolean };

/** Every rule set as tools should use it: the dashboard's edit, else the file. */
export async function effectiveRules(): Promise<EffectiveRule[]> {
  const o = await overrides();
  return ALL_RULES.map((r) =>
    o[r.id]
      ? { ...o[r.id], id: r.id, tools: r.tools, edited: true }
      : { ...r, edited: false },
  );
}

export async function effectiveRulesFor(toolId: string) {
  return (await effectiveRules()).filter((r) => r.tools.includes(toolId));
}
