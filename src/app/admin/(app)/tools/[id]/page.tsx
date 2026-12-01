import Link from "next/link";
import { notFound } from "next/navigation";
import { requirePerm } from "@/lib/admin/session";
import { listReportsForTool, toolSettingsNow } from "@/lib/admin/data";
import {
  change,
  countries,
  daily,
  devices,
  toRange,
  totals,
} from "@/lib/admin/stats";
import { effectiveRulesFor } from "@/lib/rules-store";
import { reviewDue } from "@/data/rules";
import ar from "@/i18n/dictionaries/ar.json";
import { getTool } from "@/tools";
import { LineChart } from "../../../_components/line-chart";
import { RangeTabs } from "../../../_components/range-tabs";
import { setToolPaused } from "../../../actions";
import {
  Badge,
  BarRow,
  Card,
  Empty,
  Notice,
  PageHeader,
  Pill,
  Stat,
  ago,
  danger,
  field,
  fmtDay,
  fmtNum,
  fmtPct,
  primary,
  secondary,
  toolName,
} from "../../../ui";

const CAT = ar.categories as Record<string, string>;
const country = new Intl.DisplayNames(["ar"], { type: "region" });
const DEVICE: Record<string, string> = {
  mobile: "موبايل",
  desktop: "كمبيوتر",
  tablet: "تابلت",
};

export default async function ToolPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ range?: string; saved?: string }>;
}) {
  await requirePerm("tools");
  const [{ id }, sp] = await Promise.all([params, searchParams]);
  const tool = getTool(id);
  if (!tool) notFound();
  const range = toRange(sp.range);
  const [now, prev, days, cc, dev, reports, rules, settings] =
    await Promise.all([
      totals(range, id),
      totals(range, id, 1),
      daily(range, id),
      countries(range, id),
      devices(range, id),
      listReportsForTool(id),
      effectiveRulesFor(id),
      toolSettingsNow(),
    ]);
  const set = settings.get(id);
  const devTotal = dev.reduce((s, d) => s + d.n, 0);

  return (
    <>
      <PageHeader
        title={toolName(id)}
        sub={
          <span className="flex flex-wrap items-center gap-2">
            <span dir="ltr">/{id}</span> · {CAT[tool.category]} ·{" "}
            {tool.engine === "server"
              ? "بتشتغل على السيرفر"
              : "بتشتغل في المتصفح"}
            {tool.lib && <span className="text-stone-400">· {tool.lib}</span>}
          </span>
        }
        actions={
          <>
            <Link href={`/ar/${id}`} target="_blank" className={secondary}>
              افتح الأداة
            </Link>
            <RangeTabs base={`/admin/tools/${id}`} value={range} />
          </>
        }
      />
      {sp.saved === "paused" && (
        <Notice kind="warn">
          الأداة واقفة دلوقتي، والزوار شايفين رسالة الصيانة.
        </Notice>
      )}
      {sp.saved === "resumed" && <Notice>الأداة رجعت تشتغل.</Notice>}

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat
          label="زوار"
          value={fmtNum(now.visitors)}
          delta={change(now.visitors, prev.visitors)}
        />
        <Stat
          label="مشاهدات"
          value={fmtNum(now.views)}
          delta={change(now.views, prev.views)}
        />
        <Stat
          label="استخدام"
          value={fmtNum(now.uses)}
          delta={change(now.uses, prev.uses)}
        />
        <Stat
          label="نسبة الاستخدام"
          value={fmtPct(now.views ? (now.uses / now.views) * 100 : 0)}
        />
      </div>

      <div className="mt-5 grid gap-5 xl:grid-cols-3">
        <Card title="الاستخدام يوم بيوم" className="xl:col-span-2">
          <LineChart
            name="استخدام"
            points={days.map((d) => ({ day: d.day, value: d.uses }))}
          />
        </Card>

        <Card title="حالة الأداة">
          {tool.status === "soon" ? (
            <p className="text-sm text-stone-600">
              الأداة دي لسه &quot;قريباً&quot;: صفحتها فيها فورم
              &quot;بلّغني&quot; بس.
            </p>
          ) : (
            <form action={setToolPaused} className="space-y-3">
              <input type="hidden" name="id" value={id} />
              <input
                type="hidden"
                name="paused"
                value={set?.paused ? "0" : "1"}
              />
              <p className="flex items-center gap-2 text-sm">
                {set?.paused ? (
                  <Pill className="bg-amber-100 text-amber-800">واقفة</Pill>
                ) : (
                  <Pill className="bg-teal-100 text-teal-800">شغالة</Pill>
                )}
                {set && (
                  <span className="text-stone-500">
                    آخر تغيير {ago(set.updatedAt)}{" "}
                    {set.email && `· ${set.email}`}
                  </span>
                )}
              </p>
              {!set?.paused && (
                <>
                  <p className="text-sm leading-6 text-stone-600">
                    لو فيه غلط في الحساب: وقّف الأداة، والزوار هيشوفوا رسالة إنها
                    بتتراجع لحد ما تصلحها.
                  </p>
                  <input
                    name="note"
                    placeholder="السبب (داخلي)"
                    className={field}
                  />
                </>
              )}
              {set?.paused && set.pauseNote && (
                <p className="rounded-lg bg-amber-50 p-2 text-sm">
                  {set.pauseNote}
                </p>
              )}
              <button className={set?.paused ? primary : danger}>
                {set?.paused ? "شغّل الأداة تاني" : "وقّف الأداة مؤقتاً"}
              </button>
            </form>
          )}
        </Card>
      </div>

      <div className="mt-5 grid gap-5 lg:grid-cols-3">
        <Card title="البلاغات" flush className="lg:col-span-2">
          {reports.length ? (
            <ul>
              {reports.slice(0, 10).map((r) => (
                <li
                  key={r.id}
                  className="border-t border-stone-100 first:border-0"
                >
                  <Link
                    href={`/admin/reports/${r.id}`}
                    className="flex items-center gap-3 px-5 py-2.5 text-sm hover:bg-stone-50"
                  >
                    <span className="min-w-0 flex-1 truncate" dir="auto">
                      {r.message}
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
            <Empty>مفيش بلاغات على الأداة دي.</Empty>
          )}
        </Card>

        <div className="space-y-5">
          {rules.length > 0 && (
            <Card title="القواعد اللي بتحسب بيها" flush>
              <ul>
                {rules.map((r) => (
                  <li
                    key={r.id}
                    className="border-t border-stone-100 first:border-0"
                  >
                    <Link
                      href={`/admin/rules/${r.id}`}
                      className="block px-5 py-2.5 text-sm hover:bg-stone-50"
                    >
                      <b>{r.title.ar}</b>
                      <span className="block text-xs text-stone-500">
                        مراجعة {fmtDay(r.reviewedAt)} · الجاية{" "}
                        {fmtDay(reviewDue(r))}
                        {r.edited && " · متعدّلة من اللوحة"}
                      </span>
                    </Link>
                  </li>
                ))}
              </ul>
            </Card>
          )}
          <Card title="الأجهزة والبلاد" flush>
            {devTotal ? (
              <>
                {dev.map((d) => (
                  <BarRow
                    key={d.key}
                    label={DEVICE[d.key ?? ""] ?? d.key}
                    value={d.n}
                    max={devTotal}
                  />
                ))}
                <div className="mt-2 border-t border-stone-100 pt-2">
                  {cc.slice(0, 5).map((c) => (
                    <BarRow
                      key={c.key ?? "?"}
                      label={c.key ? (country.of(c.key) ?? c.key) : "مش معروف"}
                      value={c.n}
                      max={cc[0]?.n ?? 0}
                    />
                  ))}
                </div>
              </>
            ) : (
              <Empty>مفيش زيارات في الفترة دي.</Empty>
            )}
          </Card>
        </div>
      </div>
    </>
  );
}
