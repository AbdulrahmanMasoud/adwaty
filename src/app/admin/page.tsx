import Link from "next/link";
import { requireAdmin } from "@/lib/admin/session";
import {
  openReportsByTool,
  recentRuleChanges,
  reportCounts,
} from "@/lib/admin/data";
import { effectiveRules } from "@/lib/rules-store";
import { reviewDue } from "@/data/rules";
import {
  ACTION,
  Card,
  Shell,
  fmtDateTime,
  fmtDay,
  isoDay,
  toolName,
} from "./ui";

export default async function Dashboard() {
  const admin = await requireAdmin();
  const [counts, byTool, changes, rules] = await Promise.all([
    reportCounts(),
    openReportsByTool(),
    recentRuleChanges(),
    effectiveRules(),
  ]);
  const today = isoDay();
  const soon = isoDay(30);
  const due = rules
    .map((r) => ({ r, due: reviewDue(r) }))
    .filter((x) => x.due <= soon)
    .sort((a, b) => a.due.localeCompare(b.due));
  const open = (counts.new ?? 0) + (counts.checking ?? 0);

  return (
    <Shell admin={admin} title="الرئيسية">
      <div className="grid gap-4 sm:grid-cols-3">
        <Link href="/admin/reports?status=open">
          <Card className="hover:border-coral">
            <p className="text-sm text-stone-500">بلاغات مفتوحة</p>
            <p className="font-display text-4xl font-black">{open}</p>
            <p className="text-sm text-stone-500">
              {counts.new ?? 0} جديد · {counts.checking ?? 0} بنراجعه
            </p>
          </Card>
        </Link>
        <Link href="/admin/rules">
          <Card className="hover:border-coral">
            <p className="text-sm text-stone-500">قواعد محتاجة مراجعة</p>
            <p className="font-display text-4xl font-black">
              {due.filter((x) => x.due <= today).length}
            </p>
            <p className="text-sm text-stone-500">
              و{due.filter((x) => x.due > today).length} خلال 30 يوم
            </p>
          </Card>
        </Link>
        <Card>
          <p className="text-sm text-stone-500">قواعد متعدّلة من اللوحة</p>
          <p className="font-display text-4xl font-black">
            {rules.filter((r) => r.edited).length}
          </p>
          <p className="text-sm text-stone-500">من {rules.length} قاعدة</p>
        </Card>
      </div>

      <div className="grid gap-5 lg:grid-cols-2">
        <Card title="مواعيد المراجعة">
          {due.length ? (
            <ul className="divide-y divide-stone-100">
              {due.map(({ r, due: d }) => (
                <li key={r.id} className="flex items-center gap-3 py-2">
                  <Link
                    href={`/admin/rules/${r.id}`}
                    className="font-bold hover:text-coral"
                  >
                    {r.title.ar}
                  </Link>
                  <span
                    className={
                      d <= today
                        ? "ms-auto text-sm font-bold text-red-700"
                        : "ms-auto text-sm text-stone-500"
                    }
                  >
                    {d <= today ? "متأخرة من " : ""}
                    {fmtDay(d)}
                  </span>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-stone-500">مفيش حاجة مستحقة الشهر ده.</p>
          )}
        </Card>

        <Card title="البلاغات المفتوحة حسب الأداة">
          {byTool.length ? (
            <ul className="divide-y divide-stone-100">
              {byTool.map((t) => (
                <li key={t.toolId} className="flex items-center py-2">
                  <Link
                    href={`/admin/reports?status=open&tool=${t.toolId}`}
                    className="font-bold hover:text-coral"
                  >
                    {toolName(t.toolId)}
                  </Link>
                  <span className="ms-auto font-bold">{t.n}</span>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-stone-500">مفيش بلاغات مفتوحة.</p>
          )}
        </Card>
      </div>

      <Card title="آخر تعديلات القواعد">
        {changes.length ? (
          <ul className="divide-y divide-stone-100 text-sm">
            {changes.map((c, i) => (
              <li key={i} className="flex flex-wrap gap-x-3 py-2">
                <Link
                  href={`/admin/rules/${c.ruleId}`}
                  className="font-bold hover:text-coral"
                >
                  {c.ruleId}
                </Link>
                <span>{ACTION[c.action]}</span>
                <span className="text-stone-500" dir="ltr">
                  {c.email}
                </span>
                <span className="ms-auto text-stone-500">
                  {fmtDateTime(c.createdAt)}
                </span>
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-stone-500">لسه مفيش تعديلات.</p>
        )}
      </Card>
    </Shell>
  );
}
