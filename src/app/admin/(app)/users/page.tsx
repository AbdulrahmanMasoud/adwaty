import { UserRound } from "lucide-react";
import { requireAdmin } from "@/lib/admin/session";
import { Card, PageHeader } from "../../ui";

export const metadata = { title: "المستخدمين" };

/**
 * Visitors' accounts. The site has none yet (every tool works without
 * signing in); this page is where they'll be managed once it does.
 */
export default async function UsersPage() {
  await requireAdmin();
  return (
    <>
      <PageHeader title="المستخدمين" sub="حسابات زوار الموقع." />
      <Card>
        <div className="mx-auto max-w-lg py-10 text-center">
          <span className="mx-auto mb-4 grid size-14 place-items-center rounded-2xl bg-stone-100">
            <UserRound className="size-7 text-stone-500" />
          </span>
          <h2 className="font-display text-xl font-black">
            لسه مفيش تسجيل للزوار
          </h2>
          <p className="mt-2 leading-7 text-stone-500">
            كل الأدوات شغالة من غير حساب. لما نضيف تسجيل الدخول (حفظ النتايج
            والمفضلة مثلاً)، الحسابات هتظهر هنا: بحث، وتفاصيل كل حساب، وإيقافه أو
            مسحه بطلب صاحبه.
          </p>
          <p className="mt-4 text-sm text-stone-400">
            لحد ده: الزوار بيتعدّوا من غير هوية في صفحة الأناليتكس.
          </p>
        </div>
      </Card>
    </>
  );
}
