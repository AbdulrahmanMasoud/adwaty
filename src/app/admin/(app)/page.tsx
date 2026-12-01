import Link from "next/link";
import { requireAdmin } from "@/lib/admin/session";
import { can } from "@/lib/admin/roles";
import { listReports, recentRuleChanges } from "@/lib/admin/data";
import { byTool, change, daily, liveVisitors, totals } from "@/lib/admin/stats";
import { effectiveRules } from "@/lib/rules-store";
import { reviewDue } from "@/data/rules";
import { LineChart } from "../_components/line-chart";
import {
  ACTION,
  Badge,
  BarRow,
  Card,
  Empty,
  Notice,
  PageHeader,
  Stat,
  ago,
  fmtDay,
  fmtNum,
  isoDay,
  toolName,
} from "../ui";

export const metadata = { title: "الرئيسية" };

export default async function Overview({
  searchParams,
}: {
  searchParams: Promise<{ denied?: string }>;
}) {
  const admin = await requireAdmin();
  const { denied } = await searchParams;
  const [now, prev, days, tools, live, reports, rules, changes] =
    await Promise.all([
      totals(7),
      totals(7, undefined, 1),
      daily(30),
      byTool(7),
      liveVisitors(),
      listReports({ status: "open" }),
      effectiveRules(),
      recentRuleChanges(),
    ]);
  const today = isoDay();
  const due = rules
    .map((r) => ({ r, due: reviewDue(r) }))
    .filter((x) => x.due <= isoDay(30))
    .sort((a, b) => a.due.localeCompare(b.due));
  const top = tools.slice(0, 8);
  const maxViews = Math.max(0, ...top.map((t) => t.views));
  const useRate = now.views ? (now.uses / now.views) * 100 : 0;

  return (
    <>
      <PageHeader
        title={`أهلاً${admin.name ? ` ${admin.name}` : ""} 👋`}
        sub="ملخص آخر 7 أيام مقارنةً بالـ 7 اللي قبلهم."
      />
      {denied && <Notice kind="warn">الصفحة دي مش ضمن صلاحيات حسابك.</Notice>}

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat
          label="زوار"
          value={fmtNum(now.visitors)}
          delta={change(now.visitors, prev.visitors)}
          hint={`${fmtNum(live)} دلوقتي`}
          href="/admin/analytics"
        />
        <Stat
          label="مشاهدات صفحات"
          value={fmtNum(now.views)}
          delta={change(now.views, prev.views)}
          href="/admin/analytics"
        />
        <Stat
          label="استخدام الأدوات"
          value={fmtNum(now.uses)}
          delta={change(now.uses, prev.uses)}
          hint={`${useRate.toFixed(0)}% من المشاهدات`}
          href="/admin/tools"
        />
        <Stat
          label="بلاغات مفتوحة"
          value={fmtNum(reports.length)}
          hint={`${reports.filter((r) => r.status === "new").length} جديد`}
          href="/admin/reports"
        />
      </div>

      <div className="mt-5 grid gap-5 xl:grid-cols-3">
        <Card title="المشاهدات في آخر 30 يوم" className="xl:col-span-2">
          <LineChart
            name="مشاهدة"
            points={days.map((d) => ({ day: d.day, value: d.views }))}
          />
        </Card>
        <Card
          title="أكتر الأدوات زيارة"
          action={
            <Link
              href="/admin/tools"
              className="text-sm font-bold text-teal-700"
            >
              الكل
            </Link>
          }
          flush
        >
          {top.length ? (
            top.map((t) => (
              <Link
                key={t.toolId}
                href={`/admin/tools/${t.toolId}`}
                className="block hover:bg-stone-50"
              >
                <BarRow
                  label={toolName(t.toolId)}
                  value={t.views}
                  max={maxViews}
                  extra={`${fmtNum(t.uses)} استخدام`}
                />
              </Link>
            ))
          ) : (
            <Empty>لسه مفيش زيارات متسجلة.</Empty>
          )}
        </Card>
      </div>

      <div className="mt-5 grid gap-5 lg:grid-cols-2">
        <Card
          title="آخر البلاغات المفتوحة"
          action={
            <Link
              href="/admin/reports"
              className="text-sm font-bold text-teal-700"
            >
              الكل
            </Link>
          }
          flush
        >
          {reports.length ? (
            <ul>
              {reports.slice(0, 6).map((r) => (
                <li
                  key={r.id}
                  className="border-t border-stone-100 first:border-0"
                >
                  <Link
                    href={`/admin/reports/${r.id}`}
                    className="flex items-center gap-3 px-5 py-2.5 text-sm hover:bg-stone-50"
                  >
                    <span className="min-w-0 flex-1">
                      <b className="block truncate">{toolName(r.toolId)}</b>
                      <span
                        className="block truncate text-stone-500"
                        dir="auto"
                      >
                        {r.message}
                      </span>
                    </span>
                    <Badge status={r.status} />
                    <span className="w-20 text-end text-xs text-stone-400">
                      {ago(r.createdAt)}
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          ) : (
            <Empty>مفيش بلاغات مفتوحة 🎉</Empty>
          )}
        </Card>

        {can(admin.role, "rules") && (
          <Card
            title="مواعيد مراجعة القواعد"
            action={
              <Link
                href="/admin/rules"
                className="text-sm font-bold text-teal-700"
              >
                الكل
              </Link>
            }
            flush
          >
            {due.length ? (
              <ul>
                {due.slice(0, 6).map(({ r, due: d }) => (
                  <li
                    key={r.id}
                    className="border-t border-stone-100 first:border-0"
                  >
                    <Link
                      href={`/admin/rules/${r.id}`}
                      className="flex items-center gap-3 px-5 py-2.5 text-sm hover:bg-stone-50"
                    >
                      <b className="flex-1 truncate">{r.title.ar}</b>
                      <span
                        className={
                          d <= today
                            ? "font-bold text-red-700"
                            : "text-stone-500"
                        }
                      >
                        {d <= today ? "متأخرة · " : ""}
                        {fmtDay(d)}
                      </span>
                    </Link>
                  </li>
                ))}
              </ul>
            ) : (
              <Empty>مفيش مراجعات مستحقة الشهر ده.</Empty>
            )}
            {changes.length > 0 && (
              <div className="border-t border-stone-100 px-5 pt-3 text-xs text-stone-500">
                آخر تعديل: {changes[0].ruleId} ({ACTION[changes[0].action]}){" "}
                {ago(changes[0].createdAt)}
              </div>
            )}
          </Card>
        )}
      </div>
    </>
  );
}
