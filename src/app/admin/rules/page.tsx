import Link from "next/link";
import { requireAdmin } from "@/lib/admin/session";
import { overrideInfo } from "@/lib/admin/data";
import { effectiveRules } from "@/lib/rules-store";
import { reviewDue } from "@/data/rules";
import { Card, Shell, fmtDay, isoDay, toolName } from "../ui";

export const metadata = { title: "القواعد" };

export default async function RulesPage() {
  const admin = await requireAdmin();
  const [rules, info] = await Promise.all([effectiveRules(), overrideInfo()]);
  const today = isoDay();
  const rows = rules
    .map((r) => ({ r, due: reviewDue(r) }))
    .sort((a, b) => a.due.localeCompare(b.due));

  return (
    <Shell admin={admin} title="القواعد">
      <p className="text-stone-600">
        القيم اللي الأدوات بتحسب بيها. التعديل هنا بيظهر في الموقع على طول، وملف
        الكود بيفضل القيمة الأصلية لو رجّعت.
      </p>
      <Card>
        <ul className="divide-y divide-stone-100">
          {rows.map(({ r, due }) => (
            <li key={r.id}>
              <Link
                href={`/admin/rules/${r.id}`}
                className="flex flex-col gap-1 py-3 hover:bg-stone-50 sm:flex-row sm:items-center sm:gap-3"
              >
                <span className="font-bold">{r.title.ar}</span>
                <span className="text-sm text-stone-500">
                  {r.tools.map(toolName).join("، ")}
                </span>
                {r.edited && (
                  <span
                    className="rounded-full bg-teal-100 px-2 py-0.5 text-xs font-bold text-teal-800"
                    title={info.get(r.id)?.email ?? ""}
                  >
                    متعدّلة من اللوحة
                  </span>
                )}
                <span
                  className={
                    due <= today
                      ? "text-sm font-bold text-red-700 sm:ms-auto"
                      : "text-sm text-stone-500 sm:ms-auto"
                  }
                >
                  {due <= today ? "مراجعتها متأخرة · " : "المراجعة الجاية "}
                  {fmtDay(due)}
                </span>
              </Link>
            </li>
          ))}
        </ul>
      </Card>
    </Shell>
  );
}
