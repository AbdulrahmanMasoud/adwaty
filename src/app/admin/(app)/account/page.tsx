import { requireAdmin, currentTokenHash } from "@/lib/admin/session";
import { mySessions } from "@/lib/admin/data";
import { ROLE_HINT, ROLE_LABEL } from "@/lib/admin/roles";
import { NameForm, PasswordForm } from "../../forms";
import { endMySession, signOutOthers } from "../../actions";
import { Card, Notice, PageHeader, Pill, ago, secondary } from "../../ui";

export const metadata = { title: "حسابي" };

/** A short "Chrome · macOS" from a user agent, good enough to spot a device. */
function device(ua: string | null) {
  if (!ua) return "جهاز مش معروف";
  const b = /Edg\//.test(ua)
    ? "Edge"
    : /Chrome\//.test(ua)
      ? "Chrome"
      : /Firefox\//.test(ua)
        ? "Firefox"
        : /Safari\//.test(ua)
          ? "Safari"
          : "متصفح";
  const os = /iPhone|iPad/.test(ua)
    ? "iOS"
    : /Android/.test(ua)
      ? "Android"
      : /Mac OS X/.test(ua)
        ? "macOS"
        : /Windows/.test(ua)
          ? "Windows"
          : /Linux/.test(ua)
            ? "Linux"
            : "";
  return [b, os].filter(Boolean).join(" · ");
}

export default async function AccountPage({
  searchParams,
}: {
  searchParams: Promise<{ saved?: string }>;
}) {
  const me = await requireAdmin();
  const [{ saved }, sessions, mine] = await Promise.all([
    searchParams,
    mySessions(me.id),
    currentTokenHash(),
  ]);
  return (
    <>
      <PageHeader title="حسابي" sub={<span dir="ltr">{me.email}</span>} />
      {saved === "signout" && <Notice>خرجت من كل الأجهزة التانية.</Notice>}
      {saved === "session" && <Notice>الجهاز ده خرج.</Notice>}
      <div className="grid gap-5 lg:grid-cols-2">
        <Card title="البيانات">
          <p className="mb-4 flex flex-wrap items-center gap-2 text-sm">
            <Pill className="bg-stone-900 text-white">
              {ROLE_LABEL[me.role]}
            </Pill>
            <span className="text-stone-500">{ROLE_HINT[me.role]}</span>
          </p>
          <NameForm name={me.name} />
          <p className="mt-4 text-sm text-stone-500">
            التحقق بخطوتين: <b className="text-teal-700">مفعّل</b>. لو غيّرت
            التليفون، اطلب من مالك يصفّره من صفحة الفريق.
          </p>
        </Card>
        <Card title="تغيير الباسورد">
          <PasswordForm />
        </Card>
      </div>
      <Card
        title="الأجهزة اللي داخلة بحسابك"
        className="mt-5"
        action={
          sessions.length > 1 && (
            <form action={signOutOthers}>
              <button className={secondary}>اخرج من الباقي</button>
            </form>
          )
        }
        flush
      >
        <ul>
          {sessions.map((s) => (
            <li
              key={s.tokenHash}
              className="flex flex-wrap items-center gap-3 border-t border-stone-100 px-5 py-3 text-sm first:border-0"
            >
              <span className="flex-1">
                <b>{device(s.userAgent)}</b>
                {s.tokenHash === mine && (
                  <Pill className="ms-2 bg-teal-100 text-teal-800">
                    الجهاز ده
                  </Pill>
                )}
                <span className="block text-xs text-stone-500" dir="auto">
                  دخل {ago(s.createdAt)} · {s.ip}
                </span>
              </span>
              {s.tokenHash !== mine && (
                <form action={endMySession}>
                  <input type="hidden" name="session" value={s.tokenHash} />
                  <button className="rounded-lg px-3 py-1 text-sm font-bold text-red-700 hover:bg-red-50">
                    خروج
                  </button>
                </form>
              )}
            </li>
          ))}
        </ul>
      </Card>
    </>
  );
}
