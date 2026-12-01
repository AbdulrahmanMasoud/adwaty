"use server";

import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { after } from "next/server";
import { LOCALE_CODES } from "@/i18n/locales";
import { updateTag } from "next/cache";
import { eq } from "drizzle-orm";
import { getDb, schema } from "@/lib/db";
import { clientIp, rateLimit } from "@/lib/rate-limit";
import { hashPassword, verifyPassword, verifyTotp } from "@/lib/admin/crypto";
import {
  currentAdmin,
  endSession,
  requireAdmin,
  startSession,
  verifySession,
} from "@/lib/admin/session";
import { RULES_TAG, effectiveRules } from "@/lib/rules-store";
import { ALL_RULES, isRuleId, type RuleSet } from "@/data/rules";
import { validateRule } from "@/data/rules/validate";
import { TOOLS } from "@/tools/registry";

export type FormState = {
  error?: string;
  errors?: string[];
  ok?: string;
  /** given back so the form can show it again after React resets it */
  email?: string;
  values?: Record<string, string>;
  /** changes on every answer, to remount the form with `values` */
  n?: number;
};

// compared against when the email is unknown, so timing doesn't tell
const DUMMY = hashPassword("not-a-real-password");

/* ================= sign in ================= */

export async function login(_: FormState, fd: FormData): Promise<FormState> {
  const email = String(fd.get("email") ?? "")
    .trim()
    .toLowerCase();
  const password = String(fd.get("password") ?? "");
  const ip = clientIp(await headers());
  const [byIp, byEmail] = await Promise.all([
    rateLimit(`admin-login:ip:${ip}`, 10, 900),
    rateLimit(`admin-login:email:${email}`, 5, 900),
  ]);
  if (!byIp.ok || !byEmail.ok)
    return { error: "محاولات كتير. استنى ربع ساعة وجرّب تاني.", email };

  const { db } = getDb();
  const [user] = await db
    .select()
    .from(schema.adminUsers)
    .where(eq(schema.adminUsers.email, email))
    .limit(1);
  const ok = await verifyPassword(
    password,
    user?.passwordHash ?? (await DUMMY),
  );
  if (!user || !ok || user.disabled)
    return { error: "الإيميل أو الباسورد غلط.", email };

  await startSession(user.id, false);
  redirect(user.totpEnabled ? "/admin/login/verify" : "/admin/setup-2fa");
}

/** Second step: the 6-digit code from the authenticator app. */
export async function verifyCode(
  _: FormState,
  fd: FormData,
): Promise<FormState> {
  const a = await currentAdmin();
  if (!a) redirect("/admin/login");
  const { ok } = await rateLimit(`admin-2fa:${a.id}`, 6, 900);
  if (!ok) return { error: "محاولات كتير. استنى ربع ساعة وجرّب تاني." };

  const { db } = getDb();
  const [u] = await db
    .select()
    .from(schema.adminUsers)
    .where(eq(schema.adminUsers.id, a.id));
  // setup confirms the pending secret; sign-in checks the enabled one
  const setup = String(fd.get("setup") ?? "") === "1";
  if (!u?.totpSecret || u.totpEnabled === setup)
    redirect(setup ? "/admin" : "/admin/setup-2fa");

  const step = verifyTotp(
    u.totpSecret,
    String(fd.get("code") ?? ""),
    u.totpLastStep,
  );
  if (step === null)
    return { error: "الكود غلط أو خلص وقته. جرّب الكود اللي ظاهر دلوقتي." };

  await db
    .update(schema.adminUsers)
    .set({ totpEnabled: true, totpLastStep: step, lastLoginAt: new Date() })
    .where(eq(schema.adminUsers.id, a.id));
  await verifySession();
  redirect("/admin");
}

export async function logout() {
  await endSession();
  redirect("/admin/login");
}

/* ================= reports ================= */

const STATUSES = [
  "new",
  "checking",
  "fixed",
  "not_a_bug",
  "duplicate",
] as const;

export async function updateReport(fd: FormData) {
  const a = await requireAdmin();
  const id = Number(fd.get("id"));
  const status = String(fd.get("status"));
  const note =
    String(fd.get("note") ?? "")
      .trim()
      .slice(0, 2000) || null;
  if (!Number.isInteger(id) || !STATUSES.includes(status as never)) return;
  const done = ["fixed", "not_a_bug", "duplicate"].includes(status);
  await getDb()
    .db.update(schema.calcReports)
    .set({
      status,
      adminNote: note,
      handledBy: a.id,
      resolvedAt: done ? new Date() : null,
    })
    .where(eq(schema.calcReports.id, id));
  redirect(`/admin/reports/${id}?saved=1`);
}

/* ================= rules ================= */

const TOOL_IDS = new Set(TOOLS.map((t) => t.id));
const today = () => new Date().toISOString().slice(0, 10);

async function writeRule(
  rule: RuleSet,
  action: "edit" | "reviewed" | "restore",
  userId: number,
  note: string | null,
) {
  const { db } = getDb();
  await db.transaction(async (tx) => {
    await tx
      .insert(schema.ruleOverrides)
      .values({
        ruleId: rule.id,
        rule,
        updatedBy: userId,
        updatedAt: new Date(),
      })
      .onConflictDoUpdate({
        target: schema.ruleOverrides.ruleId,
        set: { rule, updatedBy: userId, updatedAt: new Date() },
      });
    await tx
      .insert(schema.ruleHistory)
      .values({ ruleId: rule.id, rule, action, note, userId });
  });
  // tool pages and the report API read the new values right away
  updateTag(RULES_TAG);
  warmToolPages(rule.id);
}

/**
 * Pages that already sit in the cache are refreshed by the first visit after
 * a change, which still gets the old copy. Make that first visit ours.
 */
function warmToolPages(ruleId: string) {
  const tools = ALL_RULES.find((r) => r.id === ruleId)?.tools ?? [];
  const base = `http://127.0.0.1:${process.env.PORT ?? 3000}`;
  after(async () => {
    for (const locale of LOCALE_CODES)
      for (const tool of tools)
        await fetch(`${base}/${locale}/${tool}`).catch(() => {});
  });
}

const lines = (v: FormDataEntryValue | null) =>
  String(v ?? "")
    .split("\n")
    .map((s) => s.trim())
    .filter(Boolean);

/** The edit form: metadata fields + the data as JSON. */
export async function saveRule(_: FormState, fd: FormData): Promise<FormState> {
  const a = await requireAdmin();
  const id = String(fd.get("id"));
  const file = ALL_RULES.find((r) => r.id === id);
  if (!file || !isRuleId(id)) return { error: "قاعدة مش معروفة" };
  // what was typed, so a failed save doesn't wipe the form
  const values = Object.fromEntries(
    [...fd.entries()]
      .filter(([k, v]) => typeof v === "string" && !k.startsWith("$"))
      .map(([k, v]) => [k, String(v)]),
  );

  let data: unknown;
  try {
    data = JSON.parse(String(fd.get("data") ?? ""));
  } catch (e) {
    return {
      errors: [`الـ JSON مش سليم: ${(e as Error).message}`],
      values,
      n: Date.now(),
    };
  }
  const titles = lines(fd.get("sourceTitles"));
  const urls = lines(fd.get("sourceUrls"));
  const rule: RuleSet = {
    id,
    tools: file.tools,
    ...(file.country && { country: file.country }),
    title: {
      ar: String(fd.get("titleAr") ?? "").trim(),
      en: String(fd.get("titleEn") ?? "").trim(),
    },
    reviewedAt: String(fd.get("reviewedAt") ?? ""),
    reviewEveryMonths: Number(fd.get("reviewEveryMonths")),
    ...(String(fd.get("effectiveFrom") ?? "") && {
      effectiveFrom: String(fd.get("effectiveFrom")),
    }),
    sources: urls.map((url, i) => ({ title: titles[i] ?? "", url })),
    method: { ar: lines(fd.get("methodAr")), en: lines(fd.get("methodEn")) },
    ...(String(fd.get("notes") ?? "").trim() && {
      notes: String(fd.get("notes")).trim(),
    }),
    data,
  };
  if (titles.length !== urls.length)
    return {
      errors: ["عدد عناوين المصادر لازم يساوي عدد الروابط (سطر لكل مصدر)"],
      values,
      n: Date.now(),
    };
  const errors = validateRule(rule, file, TOOL_IDS);
  if (errors.length) return { errors, values, n: Date.now() };

  const note =
    String(fd.get("note") ?? "")
      .trim()
      .slice(0, 500) || null;
  await writeRule(rule, "edit", a.id, note);
  // the page shows the new version (and remounts the form with it)
  redirect(`/admin/rules/${id}?saved=edit`);
}

/** "Checked against the sources today, nothing changed." */
export async function markReviewed(fd: FormData) {
  const a = await requireAdmin();
  const id = String(fd.get("id"));
  const rule = (await effectiveRules()).find((r) => r.id === id);
  if (!rule) return;
  const { edited, ...r } = rule;
  void edited;
  await writeRule({ ...r, reviewedAt: today() }, "reviewed", a.id, null);
  redirect(`/admin/rules/${id}?saved=reviewed`);
}

/** Puts an older version back (it becomes a new history entry). */
export async function restoreVersion(fd: FormData) {
  const a = await requireAdmin();
  const historyId = Number(fd.get("historyId"));
  const { db } = getDb();
  const [h] = await db
    .select()
    .from(schema.ruleHistory)
    .where(eq(schema.ruleHistory.id, historyId));
  if (!h) return;
  const file = ALL_RULES.find((r) => r.id === h.ruleId);
  if (!file) return;
  if (!h.rule) return resetToFileFor(h.ruleId, a.id);
  const rule = h.rule as unknown as RuleSet;
  // a version from before a code change may no longer fit the tools
  if (validateRule(rule, file, TOOL_IDS).length)
    redirect(`/admin/rules/${h.ruleId}?saved=incompatible`);
  await writeRule(rule, "restore", a.id, `من النسخة #${h.id}`);
  redirect(`/admin/rules/${h.ruleId}?saved=restored`);
}

async function resetToFileFor(ruleId: string, userId: number) {
  const { db } = getDb();
  await db.transaction(async (tx) => {
    await tx
      .delete(schema.ruleOverrides)
      .where(eq(schema.ruleOverrides.ruleId, ruleId));
    await tx
      .insert(schema.ruleHistory)
      .values({ ruleId, rule: null, action: "reset", userId });
  });
  updateTag(RULES_TAG);
  warmToolPages(ruleId);
  redirect(`/admin/rules/${ruleId}?saved=reset`);
}

/** Drops the dashboard's version: the JSON file applies again. */
export async function resetToFile(fd: FormData) {
  const a = await requireAdmin();
  const id = String(fd.get("id"));
  if (!isRuleId(id)) return;
  await resetToFileFor(id, a.id);
}
