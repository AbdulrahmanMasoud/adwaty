import "server-only";
import { headers } from "next/headers";
import { getDb, schema } from "@/lib/db";
import { clientIp } from "@/lib/rate-limit";

/** Records a dashboard action. Never throws: logging mustn't break the action. */
export async function audit(
  userId: number | null,
  action: string,
  target?: string | null,
  detail?: Record<string, unknown>,
) {
  try {
    const ip = clientIp(await headers());
    await getDb()
      .db.insert(schema.adminAudit)
      .values({ userId, action, target: target ?? null, detail, ip });
  } catch (e) {
    console.error("[audit]", e);
  }
}

export const AUDIT_LABEL: Record<string, string> = {
  login: "دخل",
  logout: "خرج",
  "2fa.enabled": "فعّل التحقق بخطوتين",
  "report.update": "حدّث بلاغ",
  "rule.edit": "عدّل قاعدة",
  "rule.reviewed": "سجّل مراجعة قاعدة",
  "rule.restore": "رجّع نسخة قاعدة",
  "rule.reset": "رجّع قاعدة لملف الكود",
  "tool.pause": "أوقف أداة",
  "tool.resume": "شغّل أداة",
  "team.add": "ضاف عضو للفريق",
  "team.role": "غيّر صلاحية عضو",
  "team.disable": "أوقف حساب عضو",
  "team.enable": "رجّع حساب عضو",
  "team.reset2fa": "صفّر التحقق بخطوتين لعضو",
  "team.signout": "خرّج عضو من كل الأجهزة",
  "team.password": "عمل باسورد مؤقت لعضو",
  "account.password": "غيّر الباسورد بتاعه",
  "account.name": "غيّر اسمه",
  "account.signout-others": "خرج من الأجهزة التانية",
};
