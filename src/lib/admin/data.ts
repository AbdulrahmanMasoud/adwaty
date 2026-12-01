import "server-only";
import { and, count, desc, eq, inArray, sql } from "drizzle-orm";
import { getDb, schema } from "@/lib/db";

const {
  calcReports: R,
  adminUsers: U,
  ruleHistory: H,
  ruleOverrides: O,
} = schema;

export const OPEN = ["new", "checking"] as const;

export async function reportCounts() {
  const rows = await getDb()
    .db.select({ status: R.status, n: count() })
    .from(R)
    .groupBy(R.status);
  return Object.fromEntries(rows.map((r) => [r.status, r.n])) as Record<
    string,
    number
  >;
}

export async function listReports(f: { status?: string; tool?: string }) {
  const where = [];
  if (f.status === "open") where.push(inArray(R.status, [...OPEN]));
  else if (f.status) where.push(eq(R.status, f.status));
  if (f.tool) where.push(eq(R.toolId, f.tool));
  return getDb()
    .db.select({
      id: R.id,
      toolId: R.toolId,
      locale: R.locale,
      message: R.message,
      status: R.status,
      createdAt: R.createdAt,
    })
    .from(R)
    .where(where.length ? and(...where) : undefined)
    .orderBy(desc(R.createdAt))
    .limit(200);
}

export async function getReport(id: number) {
  const [r] = await getDb()
    .db.select({ report: R, handler: U.email })
    .from(R)
    .leftJoin(U, eq(U.id, R.handledBy))
    .where(eq(R.id, id));
  return r ?? null;
}

/** When and by whom each overridden rule was last changed. */
export async function overrideInfo() {
  const rows = await getDb()
    .db.select({ ruleId: O.ruleId, updatedAt: O.updatedAt, email: U.email })
    .from(O)
    .leftJoin(U, eq(U.id, O.updatedBy));
  return new Map(rows.map((r) => [r.ruleId, r]));
}

export async function ruleHistory(ruleId: string) {
  return getDb()
    .db.select({
      id: H.id,
      action: H.action,
      note: H.note,
      createdAt: H.createdAt,
      email: U.email,
      reviewedAt: sql<string | null>`${H.rule}->>'reviewedAt'`,
    })
    .from(H)
    .leftJoin(U, eq(U.id, H.userId))
    .where(eq(H.ruleId, ruleId))
    .orderBy(desc(H.createdAt))
    .limit(30);
}

export async function recentRuleChanges() {
  return getDb()
    .db.select({
      ruleId: H.ruleId,
      action: H.action,
      createdAt: H.createdAt,
      email: U.email,
    })
    .from(H)
    .leftJoin(U, eq(U.id, H.userId))
    .orderBy(desc(H.createdAt))
    .limit(8);
}

/** Open reports per tool, most first. */
export async function openReportsByTool() {
  return getDb()
    .db.select({ toolId: R.toolId, n: count() })
    .from(R)
    .where(inArray(R.status, [...OPEN]))
    .groupBy(R.toolId)
    .orderBy(desc(count()));
}
