import "server-only";
import { cacheLife, cacheTag } from "next/cache";

/** Tag for per-tool switches; updateTag(TOOLS_TAG) after a change. */
export const TOOLS_TAG = "tool-settings";

export type ToolSetting = { paused: boolean; pauseNote: string | null };

/** Dashboard switches per tool (only tools that have any). */
export async function toolSettings(): Promise<Record<string, ToolSetting>> {
  "use cache";
  cacheTag(TOOLS_TAG);
  cacheLife("minutes");
  if (!process.env.DATABASE_URL) return {};
  try {
    const { getDb, schema } = await import("@/lib/db");
    const rows = await Promise.race([
      getDb().db.select().from(schema.toolSettings),
      new Promise<never>((_, rej) =>
        setTimeout(() => rej(new Error("timeout")), 3000),
      ),
    ]);
    return Object.fromEntries(
      rows.map((r) => [r.toolId, { paused: r.paused, pauseNote: r.pauseNote }]),
    );
  } catch (e) {
    console.error("[tool-settings] unavailable:", e);
    return {};
  }
}
