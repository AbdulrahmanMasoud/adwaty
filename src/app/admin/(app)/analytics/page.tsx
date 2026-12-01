import Link from "next/link";
import { requirePerm } from "@/lib/admin/session";
import {
  byTool,
  change,
  countries,
  daily,
  devices,
  locales,
  otherPages,
  referrers,
  toRange,
  totals,
} from "@/lib/admin/stats";
import { LineChart } from "../../_components/line-chart";
import { RangeTabs } from "../../_components/range-tabs";
import {
  BarRow,
  Card,
  Empty,
  PageHeader,
  Stat,
  Table,
  fmtNum,
  fmtPct,
  toolName,
} from "../../ui";

export const metadata = { title: "الأناليتكس" };

const country = new Intl.DisplayNames(["ar"], { type: "region" });
const flag = (cc: string) =>
  String.fromCodePoint(...[...cc].map((c) => 0x1f1a5 + c.charCodeAt(0)));
const DEVICE: Record<string, string> = {
  mobile: "موبايل",
  desktop: "كمبيوتر",
  tablet: "تابلت",
};
const LOCALE: Record<string, string> = { ar: "العربي", en: "English" };

export default async function AnalyticsPage({
  searchParams,
}: {
  searchParams: Promise<{ range?: string }>;
}) {
  await requirePerm("analytics");
  const range = toRange((await searchParams).range);
  const [now, prev, days, tools, cc, dev, refs, langs, pages] =
    await Promise.all([
      totals(range),
      totals(range, undefined, 1),
      daily(range),
      byTool(range),
      countries(range),
      devices(range),
      referrers(range),
      locales(range),
      otherPages(range),
    ]);
  const devTotal = dev.reduce((s, d) => s + d.n, 0);
  const max = (xs: { n: number }[]) => Math.max(0, ...xs.map((x) => x.n));

  return (
    <>
      <PageHeader
        title="الأناليتكس"
        sub="من غير كوكيز ولا بيانات شخصية: الزائر بيتعدّ مرة في اليوم."
        actions={<RangeTabs base="/admin/analytics" value={range} />}
      />

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat
          label="زوار (زائر/يوم)"
          value={fmtNum(now.visitors)}
          delta={change(now.visitors, prev.visitors)}
        />
        <Stat
          label="مشاهدات"
          value={fmtNum(now.views)}
          delta={change(now.views, prev.views)}
        />
        <Stat
          label="استخدام أدوات"
          value={fmtNum(now.uses)}
          delta={change(now.uses, prev.uses)}
        />
        <Stat
          label="نسبة الاستخدام"
          value={fmtPct(now.views ? (now.uses / now.views) * 100 : 0)}
          hint="استخدام ÷ مشاهدات"
        />
      </div>

      <Card title="الزوار يوم بيوم" className="mt-5">
        <LineChart
          name="زائر"
          points={days.map((d) => ({ day: d.day, value: d.visitors }))}
        />
      </Card>

      <Card title="الأدوات" className="mt-5" flush>
        {tools.length ? (
          <Table>
            <thead>
              <tr>
                <th>الأداة</th>
                <th>زوار</th>
                <th>مشاهدات</th>
                <th>استخدام</th>
                <th>نسبة الاستخدام</th>
              </tr>
            </thead>
            <tbody>
              {tools.map((t) => (
                <tr key={t.toolId}>
                  <td>
                    <Link
                      href={`/admin/tools/${t.toolId}`}
                      className="font-bold hover:text-coral"
                    >
                      {toolName(t.toolId)}
                    </Link>
                  </td>
                  <td className="tabular-nums">{fmtNum(t.visitors)}</td>
                  <td className="tabular-nums">{fmtNum(t.views)}</td>
                  <td className="tabular-nums">{fmtNum(t.uses)}</td>
                  <td className="tabular-nums">
                    {fmtPct(t.views ? (t.uses / t.views) * 100 : 0)}
                  </td>
                </tr>
              ))}
            </tbody>
          </Table>
        ) : (
          <Empty>لسه مفيش زيارات للأدوات في الفترة دي.</Empty>
        )}
      </Card>

      <div className="mt-5 grid gap-5 lg:grid-cols-2">
        <Card title="البلاد" flush>
          {cc.length ? (
            cc.map((c) => (
              <BarRow
                key={c.key ?? "?"}
                label={
                  c.key
                    ? `${flag(c.key)}  ${country.of(c.key) ?? c.key}`
                    : "مش معروف"
                }
                value={c.n}
                max={max(cc)}
              />
            ))
          ) : (
            <Empty>مفيش بيانات.</Empty>
          )}
        </Card>
        <Card title="جاي منين" flush>
          {refs.length ? (
            refs.map((r) => (
              <BarRow
                key={r.key ?? "direct"}
                label={r.key ?? "مباشر / مش معروف"}
                value={r.n}
                max={max(refs)}
              />
            ))
          ) : (
            <Empty>مفيش بيانات.</Empty>
          )}
        </Card>
        <Card title="الأجهزة">
          {devTotal ? (
            <div className="grid grid-cols-3 gap-3 text-center">
              {(["mobile", "desktop", "tablet"] as const).map((k) => {
                const n = dev.find((d) => d.key === k)?.n ?? 0;
                return (
                  <div key={k} className="rounded-xl bg-stone-50 p-3">
                    <p className="text-sm text-stone-500">{DEVICE[k]}</p>
                    <p className="font-display text-2xl font-black">
                      {fmtPct((n / devTotal) * 100)}
                    </p>
                    <p className="text-xs text-stone-400">{fmtNum(n)}</p>
                  </div>
                );
              })}
            </div>
          ) : (
            <Empty>مفيش بيانات.</Empty>
          )}
        </Card>
        <Card title="اللغة والصفحات التانية" flush>
          {langs.map((l) => (
            <BarRow
              key={l.key ?? "-"}
              label={LOCALE[l.key ?? ""] ?? l.key ?? "—"}
              value={l.n}
              max={max(langs)}
            />
          ))}
          {pages.length > 0 && (
            <div className="mt-2 border-t border-stone-100 pt-2">
              {pages.map((p) => (
                <BarRow
                  key={p.key}
                  label={<span dir="ltr">{p.key}</span>}
                  value={p.n}
                  max={max(pages)}
                />
              ))}
            </div>
          )}
          {!langs.length && !pages.length && <Empty>مفيش بيانات.</Empty>}
        </Card>
      </div>
    </>
  );
}
