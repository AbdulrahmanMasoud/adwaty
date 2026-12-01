import { CircleAlert, CircleCheck, CircleMinus } from "lucide-react";
import { requirePerm } from "@/lib/admin/session";
import {
  checkDb,
  checkRedis,
  checkWorker,
  type Check,
} from "@/lib/admin/health";
import pkg from "../../../../../package.json";
import { Card, PageHeader, Pill, fmtNum } from "../../ui";

export const metadata = { title: "حالة السيرفر" };

function Row({ c }: { c: Check }) {
  const Icon = c.ok ? CircleCheck : c.ok === false ? CircleAlert : CircleMinus;
  return (
    <li className="flex items-center gap-3 border-t border-stone-100 px-5 py-3 first:border-0">
      <Icon
        aria-hidden
        className={
          c.ok
            ? "size-5 text-teal-600"
            : c.ok === false
              ? "size-5 text-red-600"
              : "size-5 text-stone-400"
        }
      />
      <span className="flex-1">
        <b className="block">{c.name}</b>
        {c.detail && <span className="text-sm text-stone-500">{c.detail}</span>}
      </span>
      {c.ms != null && (
        <span className="text-sm text-stone-400 tabular-nums">{c.ms}ms</span>
      )}
      <Pill
        className={
          c.ok
            ? "bg-teal-100 text-teal-800"
            : c.ok === false
              ? "bg-red-100 text-red-800"
              : undefined
        }
      >
        {c.ok ? "شغال" : c.ok === false ? "واقع" : "مش مفعّل"}
      </Pill>
    </li>
  );
}

const mb = (n: number) => `${fmtNum(Math.round(n / 1024 / 1024))} MB`;

export default async function SystemPage() {
  await requirePerm("system");
  const [db, redis, w] = await Promise.all([
    checkDb(),
    checkRedis(),
    checkWorker(),
  ]);
  const mem = process.memoryUsage();
  const up = process.uptime();
  return (
    <>
      <PageHeader title="حالة السيرفر" sub="بتتفحص دلوقتي مع كل فتحة للصفحة." />
      <div className="grid gap-5 lg:grid-cols-3">
        <Card title="الخدمات" flush className="lg:col-span-2">
          <ul>
            <Row c={db} />
            <Row c={redis} />
            <Row c={w.worker} />
            <Row c={w.bg} />
            <Row c={w.office} />
          </ul>
          {w.queue && (
            <p className="border-t border-stone-100 px-5 pt-3 text-sm text-stone-500">
              طابور الأدوات التقيلة: {w.queue.running} شغال · {w.queue.waiting}{" "}
              مستني
            </p>
          )}
        </Card>
        <Card title="التطبيق">
          <dl className="space-y-2 text-sm [&_dd]:font-bold [&_div]:flex [&_div]:justify-between [&_dt]:text-stone-500">
            <div>
              <dt>النسخة</dt>
              <dd dir="ltr">
                {pkg.version}
                {process.env.GIT_COMMIT_SHA
                  ? ` · ${process.env.GIT_COMMIT_SHA.slice(0, 7)}`
                  : ""}
              </dd>
            </div>
            <div>
              <dt>البيئة</dt>
              <dd>{process.env.NODE_ENV}</dd>
            </div>
            <div>
              <dt>Node</dt>
              <dd dir="ltr">{process.version}</dd>
            </div>
            <div>
              <dt>شغال من</dt>
              <dd>
                {up > 86400
                  ? `${Math.floor(up / 86400)} يوم`
                  : up > 3600
                    ? `${Math.floor(up / 3600)} ساعة`
                    : `${Math.floor(up / 60)} دقيقة`}
              </dd>
            </div>
            <div>
              <dt>الذاكرة</dt>
              <dd dir="ltr">{mb(mem.rss)}</dd>
            </div>
          </dl>
        </Card>
      </div>
      {db.stats && (
        <Card title="البيانات" className="mt-5">
          <dl className="grid grid-cols-2 gap-3 text-center sm:grid-cols-4">
            {[
              ["حجم القاعدة", db.stats.size],
              ["أحداث الأناليتكس", fmtNum(Number(db.stats.events))],
              ["البلاغات", fmtNum(Number(db.stats.reports))],
              ["قواعد متعدّلة", fmtNum(Number(db.stats.overrides))],
            ].map(([k, v]) => (
              <div key={k} className="rounded-xl bg-stone-50 p-3">
                <dt className="text-sm text-stone-500">{k}</dt>
                <dd className="font-display text-xl font-black" dir="ltr">
                  {v}
                </dd>
              </div>
            ))}
          </dl>
        </Card>
      )}
    </>
  );
}
