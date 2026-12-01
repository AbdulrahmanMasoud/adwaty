import {
  bigint,
  boolean,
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
      .$type<{ id: string; reviewedAt: string; edited?: boolean }[]>()
      .notNull()
      .default([]),
    status: text("status").notNull().default("new"),
    adminNote: text("admin_note"),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    resolvedAt: timestamp("resolved_at", { withTimezone: true }),
    handledBy: bigint("handled_by", { mode: "number" }),
  },
  (t) => [
    index("calc_reports_open_idx")
      .on(t.createdAt.desc())
      .where(sql`${t.status} IN ('new', 'checking')`),
    index("calc_reports_tool_idx").on(t.toolId, t.createdAt.desc()),
  ],
);

export const adminUsers = pgTable("admin_users", {
  id: bigint("id", { mode: "number" }).primaryKey().generatedAlwaysAsIdentity(),
  email: text("email").notNull().unique(),
  name: text("name").notNull().default(""),
  passwordHash: text("password_hash").notNull(),
  totpSecret: text("totp_secret"),
  totpEnabled: boolean("totp_enabled").notNull().default(false),
  totpLastStep: bigint("totp_last_step", { mode: "number" }),
  disabled: boolean("disabled").notNull().default(false),
  role: text("role")
    .$type<"owner" | "editor" | "support">()
    .notNull()
    .default("support"),
  mustChangePassword: boolean("must_change_password").notNull().default(false),
  createdAt: timestamp("created_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
  lastLoginAt: timestamp("last_login_at", { withTimezone: true }),
});

export const adminSessions = pgTable(
  "admin_sessions",
  {
    tokenHash: text("token_hash").primaryKey(),
    userId: bigint("user_id", { mode: "number" }).notNull(),
    verified: boolean("verified").notNull().default(false),
    ip: text("ip"),
    userAgent: text("user_agent"),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
  },
  (t) => [
    index("admin_sessions_user_idx").on(t.userId),
    index("admin_sessions_expiry_idx").on(t.expiresAt),
  ],
);

export const ruleOverrides = pgTable("rule_overrides", {
  ruleId: text("rule_id").primaryKey(),
  rule: jsonb("rule").$type<Record<string, unknown>>().notNull(),
  updatedBy: bigint("updated_by", { mode: "number" }),
  updatedAt: timestamp("updated_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
});

export const ruleHistory = pgTable(
  "rule_history",
  {
    id: bigint("id", { mode: "number" })
      .primaryKey()
      .generatedAlwaysAsIdentity(),
    ruleId: text("rule_id").notNull(),
    rule: jsonb("rule").$type<Record<string, unknown>>(),
    action: text("action")
      .$type<"edit" | "reviewed" | "restore" | "reset">()
      .notNull(),
    note: text("note"),
    userId: bigint("user_id", { mode: "number" }),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (t) => [index("rule_history_rule_idx").on(t.ruleId, t.createdAt.desc())],
);

export const events = pgTable(
  "events",
  {
    id: bigint("id", { mode: "number" })
      .primaryKey()
      .generatedAlwaysAsIdentity(),
    ts: timestamp("ts", { withTimezone: true }).notNull().defaultNow(),
    type: text("type").$type<"view" | "use">().notNull(),
    path: text("path").notNull(),
    toolId: text("tool_id"),
    locale: text("locale"),
    country: text("country"),
    device: text("device").$type<"mobile" | "tablet" | "desktop">().notNull(),
    referrer: text("referrer"),
    visitor: text("visitor").notNull(),
  },
  (t) => [index("events_ts_idx").on(t.ts)],
);

export const adminAudit = pgTable("admin_audit", {
  id: bigint("id", { mode: "number" }).primaryKey().generatedAlwaysAsIdentity(),
  ts: timestamp("ts", { withTimezone: true }).notNull().defaultNow(),
  userId: bigint("user_id", { mode: "number" }),
  action: text("action").notNull(),
  target: text("target"),
  detail: jsonb("detail").$type<Record<string, unknown>>(),
  ip: text("ip"),
});

export const toolSettings = pgTable("tool_settings", {
  toolId: text("tool_id").primaryKey(),
  paused: boolean("paused").notNull().default(false),
  pauseNote: text("pause_note"),
  updatedBy: bigint("updated_by", { mode: "number" }),
  updatedAt: timestamp("updated_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
});
