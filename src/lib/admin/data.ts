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

/** Per-tool switches, straight from the DB (the site reads a cached copy). */
export async function toolSettingsNow() {
  const rows = await getDb()
    .db.select({
      toolId: schema.toolSettings.toolId,
      paused: schema.toolSettings.paused,
      pauseNote: schema.toolSettings.pauseNote,
      updatedAt: schema.toolSettings.updatedAt,
      email: U.email,
    })
    .from(schema.toolSettings)
    .leftJoin(U, eq(U.id, schema.toolSettings.updatedBy));
  return new Map(rows.map((r) => [r.toolId, r]));
}

/** Reports of any status per tool. */
export async function reportsByTool() {
  const rows = await getDb()
    .db.select({ toolId: R.toolId, status: R.status, n: count() })
    .from(R)
    .groupBy(R.toolId, R.status);
  const m = new Map<string, { open: number; all: number }>();
  for (const r of rows) {
    const x = m.get(r.toolId) ?? { open: 0, all: 0 };
    x.all += r.n;
    if ((OPEN as readonly string[]).includes(r.status)) x.open += r.n;
    m.set(r.toolId, x);
  }
  return m;
}

export async function teamList() {
  const rows = await getDb()
    .db.select({
      id: U.id,
      email: U.email,
      name: U.name,
      role: U.role,
      totpEnabled: U.totpEnabled,
      disabled: U.disabled,
      mustChangePassword: U.mustChangePassword,
      createdAt: U.createdAt,
      lastLoginAt: U.lastLoginAt,
      sessions: sql<number>`(select count(*)::int from admin_sessions s where s.user_id = ${U.id} and s.expires_at > now())`,
    })
    .from(U)
    .orderBy(U.createdAt);
  return rows;
}

export async function mySessions(userId: number) {
  return getDb()
    .db.select({
      tokenHash: schema.adminSessions.tokenHash,
      ip: schema.adminSessions.ip,
      userAgent: schema.adminSessions.userAgent,
      createdAt: schema.adminSessions.createdAt,
      expiresAt: schema.adminSessions.expiresAt,
    })
    .from(schema.adminSessions)
    .where(
      and(
        eq(schema.adminSessions.userId, userId),
        sql`${schema.adminSessions.expiresAt} > now()`,
      ),
    )
    .orderBy(desc(schema.adminSessions.createdAt));
}

export async function auditLog(f: { user?: number; limit?: number }) {
  const A = schema.adminAudit;
  return getDb()
    .db.select({
      id: A.id,
      ts: A.ts,
      action: A.action,
      target: A.target,
      detail: A.detail,
      ip: A.ip,
      email: U.email,
      userId: A.userId,
    })
    .from(A)
    .leftJoin(U, eq(U.id, A.userId))
    .where(f.user ? eq(A.userId, f.user) : undefined)
    .orderBy(desc(A.ts))
    .limit(f.limit ?? 200);
}

export async function listReportsForTool(toolId: string) {
  return listReports({ tool: toolId });
}

/**
 * Read again, not from the request's cached session: right after the
 * password is changed the same request renders the page.
 */
export async function stillMustChange(id: number) {
  const [u] = await getDb()
    .db.select({ m: U.mustChangePassword })
    .from(U)
    .where(eq(U.id, id));
  return !!u?.m;
}
