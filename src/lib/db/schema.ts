import {
  bigint,
  index,
  jsonb,
  pgTable,
  text,
  timestamp,
  unique,
} from "drizzle-orm/pg-core";
import { sql } from "drizzle-orm";

/**
 * Query-side mirror of db/migrations. The SQL migrations are the source of truth;
 * keep this file in step with them (CI runs both).
 */
export const notifySignups = pgTable(
  "notify_signups",
  {
    id: bigint("id", { mode: "number" })
      .primaryKey()
      .generatedAlwaysAsIdentity(),
    email: text("email").notNull(),
    toolId: text("tool_id").notNull(),
    locale: text("locale").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    notifiedAt: timestamp("notified_at", { withTimezone: true }),
  },
  (t) => [
    unique("notify_signups_email_tool_key").on(t.email, t.toolId),
    index("notify_signups_pending_idx")
      .on(t.toolId)
      .where(sql`${t.notifiedAt} IS NULL`),
  ],
);

export const calcReports = pgTable(
  "calc_reports",
  {
    id: bigint("id", { mode: "number" })
      .primaryKey()
      .generatedAlwaysAsIdentity(),
    toolId: text("tool_id").notNull(),
    locale: text("locale").notNull(),
    message: text("message").notNull(),
    email: text("email"),
    inputs: jsonb("inputs")
      .$type<{ label: string; value: string }[]>()
      .notNull()
      .default([]),
    results: text("results").notNull().default(""),
    rules: jsonb("rules")
      .$type<{ id: string; reviewedAt: string }[]>()
      .notNull()
      .default([]),
    status: text("status").notNull().default("new"),
    adminNote: text("admin_note"),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    resolvedAt: timestamp("resolved_at", { withTimezone: true }),
  },
  (t) => [
    index("calc_reports_open_idx")
      .on(t.createdAt.desc())
      .where(sql`${t.status} IN ('new', 'checking')`),
    index("calc_reports_tool_idx").on(t.toolId, t.createdAt.desc()),
  ],
);
