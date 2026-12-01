import { redirect } from "next/navigation";
import { eq } from "drizzle-orm";
import QRCode from "qrcode";
import { getDb, schema } from "@/lib/db";
import { newTotpSecret, otpauthUrl } from "@/lib/admin/crypto";
import { currentAdmin } from "@/lib/admin/session";
import { CodeForm } from "../forms";

export const metadata = { title: "تفعيل التحقق بخطوتين" };

/** First sign-in: 2FA is required before anything else. */
export default async function Setup2faPage() {
  const a = await currentAdmin();
  if (!a) redirect("/admin/login");
  if (a.totpEnabled) redirect(a.verified ? "/admin" : "/admin/login/verify");

  const { db } = getDb();
  const [u] = await db
    .select({ secret: schema.adminUsers.totpSecret })
    .from(schema.adminUsers)
    .where(eq(schema.adminUsers.id, a.id));
  // the same pending secret until it's confirmed, so a reload keeps the QR
  let secret = u?.secret;
  if (!secret) {
    secret = newTotpSecret();
    await db
      .update(schema.adminUsers)
      .set({ totpSecret: secret })
      .where(eq(schema.adminUsers.id, a.id));
  }
  const qr = await QRCode.toDataURL(otpauthUrl(secret, a.email), {
    margin: 1,
    width: 220,
  });

  return (
    <main className="mx-auto max-w-sm px-4 py-12">
      <h1 className="mb-2 text-center font-display text-2xl font-black">
        فعّل التحقق بخطوتين
      </h1>
      <p className="mb-6 text-center leading-7 text-stone-500">
        مطلوب لكل حساب في اللوحة. امسح الكود بتطبيق زي Google Authenticator أو
        1Password، وبعدين اكتب الأرقام اللي هتظهر.
      </p>
      <div className="space-y-5 rounded-2xl border border-stone-200 bg-white p-6">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={qr}
          alt="كود QR للتطبيق"
          width={220}
          height={220}
          className="mx-auto"
        />
        <p className="text-center text-sm text-stone-500">
          أو اكتب المفتاح بإيدك:
          <code
            dir="ltr"
            className="mt-1 block break-all rounded-lg bg-stone-100 p-2 font-mono text-stone-800"
          >
            {secret.match(/.{1,4}/g)?.join(" ")}
          </code>
        </p>
        <CodeForm setup />
      </div>
    </main>
  );
}
