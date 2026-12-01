import { redirect } from "next/navigation";
import { currentAdmin } from "@/lib/admin/session";
import { CodeForm } from "../../forms";

export const metadata = { title: "التحقق بخطوتين" };

export default async function VerifyPage() {
  const a = await currentAdmin();
  if (!a) redirect("/admin/login");
  if (a.verified) redirect("/admin");
  if (!a.totpEnabled) redirect("/admin/setup-2fa");
  return (
    <main className="mx-auto max-w-sm px-4 py-16">
      <h1 className="mb-2 text-center font-display text-2xl font-black">
        التحقق بخطوتين
      </h1>
      <p className="mb-6 text-center text-stone-500">
        افتح تطبيق Authenticator واكتب الكود اللي ظاهر لأدواتي.
      </p>
      <div className="rounded-2xl border border-stone-200 bg-white p-6">
        <CodeForm />
      </div>
    </main>
  );
}
