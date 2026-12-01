"use server";

import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { after } from "next/server";
import { LOCALE_CODES } from "@/i18n/locales";
import { revalidatePath, updateTag } from "next/cache";
import { and, eq, ne } from "drizzle-orm";
import { getDb, schema } from "@/lib/db";
import { clientIp, rateLimit } from "@/lib/rate-limit";
import {
  hashPassword,
  newToken,
  verifyPassword,
  verifyTotp,
} from "@/lib/admin/crypto";
import {
  currentAdmin,
  currentTokenHash,
  endSession,
  requireAdmin,
  requirePerm,
  startSession,
  verifySession,
} from "@/lib/admin/session";
import { audit } from "@/lib/admin/audit";
import type { Role } from "@/lib/admin/roles";
import { TOOLS_TAG } from "@/lib/tool-settings";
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
  await audit(a.id, setup ? "2fa.enabled" : "login");
  redirect("/admin");
}

export async function logout() {
  const a = await currentAdmin();
  if (a) await audit(a.id, "logout");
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
  const a = await requirePerm("reports");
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
  await audit(a.id, "report.update", `#${id}`, { status });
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
  warmToolPages(ALL_RULES.find((r) => r.id === rule.id)?.tools ?? []);
  await audit(userId, `rule.${action}`, rule.id, note ? { note } : undefined);
}

/**
 * Pages that already sit in the cache are refreshed by the first visit after
 * a change, which still gets the old copy. Make that first visit ours.
 */
function warmToolPages(tools: readonly string[]) {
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
  const a = await requirePerm("rules");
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
  const a = await requirePerm("rules");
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
  const a = await requirePerm("rules");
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
  warmToolPages(ALL_RULES.find((r) => r.id === ruleId)?.tools ?? []);
  await audit(userId, "rule.reset", ruleId);
  redirect(`/admin/rules/${ruleId}?saved=reset`);
}

/** Drops the dashboard's version: the JSON file applies again. */
export async function resetToFile(fd: FormData) {
  const a = await requirePerm("rules");
  const id = String(fd.get("id"));
  if (!isRuleId(id)) return;
  await resetToFileFor(id, a.id);
}

/* ================= tools ================= */

/** Pauses a tool (maintenance notice instead of the tool) or resumes it. */
export async function setToolPaused(fd: FormData) {
  const a = await requirePerm("tools");
  const id = String(fd.get("id"));
  if (!TOOL_IDS.has(id)) return;
  const paused = fd.get("paused") === "1";
  const note =
    String(fd.get("note") ?? "")
      .trim()
      .slice(0, 300) || null;
  await getDb()
    .db.insert(schema.toolSettings)
    .values({ toolId: id, paused, pauseNote: note, updatedBy: a.id })
    .onConflictDoUpdate({
      target: schema.toolSettings.toolId,
      set: { paused, pauseNote: note, updatedBy: a.id, updatedAt: new Date() },
    });
  updateTag(TOOLS_TAG);
  warmToolPages([id]);
  await audit(
    a.id,
    paused ? "tool.pause" : "tool.resume",
    id,
    note ? { note } : undefined,
  );
  redirect(`/admin/tools/${id}?saved=${paused ? "paused" : "resumed"}`);
}

/* ================= team ================= */

const ROLES: Role[] = ["owner", "editor", "support"];
const validEmail = (e: string) =>
  /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e) && e.length <= 254;

/** A readable one-time password: 4 groups of 4 (shown once to the owner). */
function tempPassword() {
  return newToken()
    .replace(/[^a-zA-Z0-9]/g, "")
    .slice(0, 16)
    .match(/.{4}/g)!
    .join("-");
}

async function owners() {
  const rows = await getDb()
    .db.select({ id: schema.adminUsers.id })
    .from(schema.adminUsers)
    .where(
      and(
        eq(schema.adminUsers.role, "owner"),
        eq(schema.adminUsers.disabled, false),
      ),
    );
  return rows.map((r) => r.id);
}

export async function addMember(
  _: FormState,
  fd: FormData,
): Promise<FormState> {
  const a = await requirePerm("team");
  const email = String(fd.get("email") ?? "")
    .trim()
    .toLowerCase();
  const name = String(fd.get("name") ?? "")
    .trim()
    .slice(0, 80);
  const role = String(fd.get("role")) as Role;
  if (!validEmail(email)) return { error: "اكتب إيميل صحيح." };
  if (!ROLES.includes(role)) return { error: "اختار صلاحية." };
  const { db } = getDb();
  const [exists] = await db
    .select({ id: schema.adminUsers.id })
    .from(schema.adminUsers)
    .where(eq(schema.adminUsers.email, email));
  if (exists) return { error: "الإيميل ده عنده حساب بالفعل." };
  const pw = tempPassword();
  await db.insert(schema.adminUsers).values({
    email,
    name,
    role,
    passwordHash: await hashPassword(pw),
    mustChangePassword: true,
  });
  await audit(a.id, "team.add", email, { role });
  return {
    ok: `اتعمل الحساب. ابعت لـ ${email} الباسورد المؤقت ده (مش هيظهر تاني): ${pw}. أول ما يدخل هيغيّره ويفعّل التحقق بخطوتين.`,
  };
}

/** Role changes, disable/enable, 2FA reset, sign-out everywhere, temp password. */
export async function manageMember(
  _: FormState,
  fd: FormData,
): Promise<FormState> {
  const a = await requirePerm("team");
  const id = Number(fd.get("id"));
  const op = String(fd.get("op"));
  const { db } = getDb();
  const [u] = await db
    .select()
    .from(schema.adminUsers)
    .where(eq(schema.adminUsers.id, id));
  if (!u) return { error: "العضو مش موجود." };
  if (u.id === a.id && op !== "signout")
    return { error: "التغييرات دي على حسابك من صفحة حسابي." };
  const lastOwner = u.role === "owner" && (await owners()).length <= 1;
  const signOut = () =>
    db.delete(schema.adminSessions).where(eq(schema.adminSessions.userId, id));

  switch (op) {
    case "role": {
      const role = String(fd.get("role")) as Role;
      if (!ROLES.includes(role)) return { error: "صلاحية مش معروفة." };
      if (lastOwner && role !== "owner")
        return { error: "لازم يفضل مالك واحد على الأقل." };
      await db
        .update(schema.adminUsers)
        .set({ role })
        .where(eq(schema.adminUsers.id, id));
      await audit(a.id, "team.role", u.email, { from: u.role, to: role });
      return { ok: "اتغيرت الصلاحية." };
    }
    case "disable":
      if (lastOwner) return { error: "لازم يفضل مالك واحد على الأقل." };
      await db
        .update(schema.adminUsers)
        .set({ disabled: true })
        .where(eq(schema.adminUsers.id, id));
      await signOut();
      await audit(a.id, "team.disable", u.email);
      return { ok: "اتوقف الحساب وخرج من كل الأجهزة." };
    case "enable":
      await db
        .update(schema.adminUsers)
        .set({ disabled: false })
        .where(eq(schema.adminUsers.id, id));
      await audit(a.id, "team.enable", u.email);
      return { ok: "الحساب رجع يشتغل." };
    case "reset2fa":
      await db
        .update(schema.adminUsers)
        .set({ totpSecret: null, totpEnabled: false, totpLastStep: null })
        .where(eq(schema.adminUsers.id, id));
      await signOut();
      await audit(a.id, "team.reset2fa", u.email);
      return { ok: "اتصفّر التحقق بخطوتين؛ هيفعّله تاني أول ما يدخل." };
    case "password": {
      const pw = tempPassword();
      await db
        .update(schema.adminUsers)
        .set({ passwordHash: await hashPassword(pw), mustChangePassword: true })
        .where(eq(schema.adminUsers.id, id));
      await signOut();
      await audit(a.id, "team.password", u.email);
      return { ok: `باسورد مؤقت لـ ${u.email} (مش هيظهر تاني): ${pw}` };
    }
    case "signout":
      await signOut();
      await audit(a.id, "team.signout", u.email);
      if (u.id === a.id) redirect("/admin/login");
      return { ok: "خرج من كل الأجهزة." };
  }
  return { error: "عملية مش معروفة." };
}

/* ================= my account ================= */

export async function changePassword(
  _: FormState,
  fd: FormData,
): Promise<FormState> {
  const a = await requireAdmin();
  const current = String(fd.get("current") ?? "");
  const next = String(fd.get("next") ?? "");
  const again = String(fd.get("again") ?? "");
  const { ok } = await rateLimit(`admin-pw:${a.id}`, 5, 900);
  if (!ok) return { error: "محاولات كتير. استنى ربع ساعة." };
  const { db } = getDb();
  const [u] = await db
    .select()
    .from(schema.adminUsers)
    .where(eq(schema.adminUsers.id, a.id));
  if (!u || !(await verifyPassword(current, u.passwordHash)))
    return { error: "الباسورد الحالي غلط." };
  if (next.length < 12)
    return { error: "الباسورد الجديد لازم 12 حرف على الأقل." };
  if (next !== again) return { error: "الباسوردين مش زي بعض." };
  if (next === current) return { error: "اختار باسورد مختلف عن الحالي." };
  await db
    .update(schema.adminUsers)
    .set({ passwordHash: await hashPassword(next), mustChangePassword: false })
    .where(eq(schema.adminUsers.id, a.id));
  // other devices must sign in with the new password
  const th = await currentTokenHash();
  if (th)
    await db
      .delete(schema.adminSessions)
      .where(
        and(
          eq(schema.adminSessions.userId, a.id),
          ne(schema.adminSessions.tokenHash, th),
        ),
      );
  await audit(a.id, "account.password");
  if (u.mustChangePassword) {
    // the layout chose the forced form: have it render again
    revalidatePath("/admin", "layout");
    redirect("/admin");
  }
  return { ok: "اتغير الباسورد، والأجهزة التانية خرجت." };
}

export async function updateName(
  _: FormState,
  fd: FormData,
): Promise<FormState> {
  const a = await requireAdmin();
  const name = String(fd.get("name") ?? "")
    .trim()
    .slice(0, 80);
  await getDb()
    .db.update(schema.adminUsers)
    .set({ name })
    .where(eq(schema.adminUsers.id, a.id));
  await audit(a.id, "account.name");
  return { ok: "اتحفظ." };
}

export async function signOutOthers() {
  const a = await requireAdmin();
  const th = await currentTokenHash();
  if (th)
    await getDb()
      .db.delete(schema.adminSessions)
      .where(
        and(
          eq(schema.adminSessions.userId, a.id),
          ne(schema.adminSessions.tokenHash, th),
        ),
      );
  await audit(a.id, "account.signout-others");
  redirect("/admin/account?saved=signout");
}

/** Ends one of my own sessions (from the sessions list). */
export async function endMySession(fd: FormData) {
  const a = await requireAdmin();
  const hash = String(fd.get("session"));
  await getDb()
    .db.delete(schema.adminSessions)
    .where(
      and(
        eq(schema.adminSessions.userId, a.id),
        eq(schema.adminSessions.tokenHash, hash),
      ),
    );
  redirect("/admin/account?saved=session");
}
