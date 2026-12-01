import Link from "next/link";
import { notFound } from "next/navigation";
import { requirePerm } from "@/lib/admin/session";
import { getReport } from "@/lib/admin/data";
import { updateReport } from "../../../actions";
import {
  Badge,
  Card,
  STATUS,
  PageHeader,
  fmtDateTime,
  fmtDay,
  primary,
  toolName,
} from "../../../ui";

export const metadata = { title: "بلاغ" };

export default async function ReportPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ saved?: string }>;
}) {
  await requirePerm("reports");
  const [{ id }, { saved }] = await Promise.all([params, searchParams]);
  const row = await getReport(Number(id));
  if (!row) notFound();
  const r = row.report;

  return (
    <>
      <PageHeader title={`بلاغ #${r.id} — ${toolName(r.toolId)}`} />
      <div className="flex flex-wrap items-center gap-3 text-sm text-stone-500">
        <Badge status={r.status} />
        <span>{fmtDateTime(r.createdAt)}</span>
        <span>لغة الصفحة: {r.locale}</span>
        <Link
          href={`/${r.locale}/${r.toolId}`}
          target="_blank"
          className="font-bold text-teal-700 underline"
        >
          افتح الأداة
        </Link>
      </div>

      <Card title="البلاغ">
        <p className="whitespace-pre-wrap leading-7" dir="auto">
          {r.message}
        </p>
        {r.email && (
          <p className="mt-3 text-sm">
            للرد:{" "}
            <a
              href={`mailto:${r.email}`}
              dir="ltr"
              className="text-teal-700 underline"
            >
              {r.email}
            </a>
          </p>
        )}
      </Card>

      <div className="grid gap-5 lg:grid-cols-2">
        <Card title="المدخلات وقتها">
          {r.inputs.length ? (
            <dl className="divide-y divide-stone-100 text-sm">
              {r.inputs.map((i, k) => (
                <div key={k} className="flex gap-3 py-1.5">
                  <dt className="text-stone-500">{i.label}</dt>
                  <dd className="ms-auto font-bold" dir="auto">
                    {i.value}
                  </dd>
                </div>
              ))}
            </dl>
          ) : (
            <p className="text-stone-500">مفيش.</p>
          )}
        </Card>
        <Card title="النتيجة اللي ظهرت">
          <p className="whitespace-pre-wrap text-sm leading-6" dir="auto">
            {r.results || "—"}
          </p>
        </Card>
      </div>

      <Card title="القواعد اللي اتحسب بيها">
        <ul className="space-y-1 text-sm">
          {r.rules.map((x) => (
            <li key={x.id}>
              <Link
                href={`/admin/rules/${x.id}`}
                className="font-bold text-teal-700 underline"
              >
                {x.id}
              </Link>{" "}
              — مراجعة {fmtDay(x.reviewedAt)}
              {x.edited ? " · نسخة اللوحة" : " · نسخة الكود"}
            </li>
          ))}
        </ul>
      </Card>

      <Card title="المتابعة">
        <form action={updateReport} className="space-y-3">
          <input type="hidden" name="id" value={r.id} />
          <div className="flex flex-wrap gap-2">
            {Object.entries(STATUS).map(([value, s]) => (
              <label
                key={value}
                className="flex cursor-pointer items-center gap-2 rounded-full border border-stone-300 px-3 py-1.5 text-sm font-bold has-checked:border-coral has-checked:bg-coral/10"
              >
                <input
                  type="radio"
                  name="status"
                  value={value}
                  defaultChecked={r.status === value}
                  className="accent-coral"
                />
                {s.label}
              </label>
            ))}
          </div>
          <textarea
            name="note"
            rows={3}
            defaultValue={r.adminNote ?? ""}
            placeholder="ملاحظة داخلية: لقيت إيه، صلّحت إيه…"
            className="w-full rounded-xl border border-stone-300 p-3"
          />
          <div className="flex items-center gap-3">
            <button className={primary}>احفظ</button>
            {saved && <span className="text-sm text-teal-700">اتحفظ.</span>}
            {row.handler && (
              <span className="ms-auto text-sm text-stone-500" dir="ltr">
                {row.handler}
              </span>
            )}
          </div>
        </form>
      </Card>
    </>
  );
}
