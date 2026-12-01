import "server-only";
import { cache } from "react";
import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { and, eq, gt, lt } from "drizzle-orm";
import { getDb, schema } from "@/lib/db";
import { clientIp } from "@/lib/rate-limit";
import { newToken, sha256 } from "./crypto";
import { can, type Perm, type Role } from "./roles";

const COOKIE = "adwaty_admin";
const DAYS = 7;

export type Admin = {
  id: number;
  email: string;
  name: string;
  role: Role;
  mustChangePassword: boolean;
  totpEnabled: boolean;
  /** passed the second factor in this session */
  verified: boolean;
};

/** Starts a session after the password; `verified` once 2FA is passed too. */
export async function startSession(userId: number, verified: boolean) {
  const token = newToken();
  const h = await headers();
  const { db } = getDb();
  await db.insert(schema.adminSessions).values({
    tokenHash: sha256(token),
    userId,
    verified,
    ip: clientIp(h),
    userAgent: h.get("user-agent")?.slice(0, 300) ?? null,
    expiresAt: new Date(Date.now() + DAYS * 864e5),
  });
  // old sessions of anyone: tidy up now and then
  await db
    .delete(schema.adminSessions)
    .where(lt(schema.adminSessions.expiresAt, new Date()));
  (await cookies()).set(COOKIE, token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "strict",
    // only the dashboard ever sees it
    path: "/admin",
    maxAge: DAYS * 86400,
  });
}

async function tokenHash() {
  const token = (await cookies()).get(COOKIE)?.value;
  return token ? sha256(token) : null;
}

/** The signed-in admin for this request, or null. */
export const currentAdmin = cache(async (): Promise<Admin | null> => {
  // dashboard pages are per request: read the clock, the DB, etc. freely
  await connection();
  const th = await tokenHash();
  if (!th) return null;
  const { db } = getDb();
  const [row] = await db
    .select({
      id: schema.adminUsers.id,
      email: schema.adminUsers.email,
      name: schema.adminUsers.name,
      role: schema.adminUsers.role,
      mustChangePassword: schema.adminUsers.mustChangePassword,
      totpEnabled: schema.adminUsers.totpEnabled,
      disabled: schema.adminUsers.disabled,
      verified: schema.adminSessions.verified,
    })
    .from(schema.adminSessions)
    .innerJoin(
      schema.adminUsers,
      eq(schema.adminUsers.id, schema.adminSessions.userId),
    )
    .where(
      and(
        eq(schema.adminSessions.tokenHash, th),
        gt(schema.adminSessions.expiresAt, new Date()),
      ),
    )
    .limit(1);
  if (!row || row.disabled) return null;
  const { disabled, ...admin } = row;
  void disabled;
  return admin;
});

/** Marks this session as past the second factor. */
export async function verifySession() {
  const th = await tokenHash();
  if (!th) return;
  await getDb()
    .db.update(schema.adminSessions)
    .set({ verified: true })
    .where(eq(schema.adminSessions.tokenHash, th));
}

export async function endSession() {
  const th = await tokenHash();
  if (th)
    await getDb()
      .db.delete(schema.adminSessions)
      .where(eq(schema.adminSessions.tokenHash, th));
  (await cookies()).delete({ name: COOKIE, path: "/admin" });
}

/**
 * For every admin page and action: the admin, fully signed in (password
 * and 2FA). Otherwise sends them to the step they still need.
 */
export async function requireAdmin(): Promise<Admin> {
  const a = await currentAdmin();
  if (!a) redirect("/admin/login");
  if (!a.verified)
    redirect(a.totpEnabled ? "/admin/login/verify" : "/admin/setup-2fa");
  return a;
}

/** requireAdmin + a permission; others go back to the overview. */
export async function requirePerm(perm: Perm): Promise<Admin> {
  const a = await requireAdmin();
  if (!can(a.role, perm)) redirect("/admin?denied=1");
  return a;
}

/** The id of this session (to tell it apart in the sessions list). */
export async function currentTokenHash() {
  return tokenHash();
}
