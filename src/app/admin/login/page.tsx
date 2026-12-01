import { redirect } from "next/navigation";
import { currentAdmin } from "@/lib/admin/session";
import { LoginForm } from "../forms";

export const metadata = { title: "دخول" };

export default async function LoginPage() {
  const a = await currentAdmin();
  if (a?.verified) redirect("/admin");
  return (
    <main className="mx-auto max-w-sm px-4 py-16">
      <h1 className="mb-6 text-center font-display text-2xl font-black">
        لوحة أدواتي
      </h1>
      <div className="rounded-2xl border border-stone-200 bg-white p-6">
        <LoginForm />
      </div>
    </main>
  );
}
