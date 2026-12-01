import { createHash } from "node:crypto";
import Link from "next/link";
import { notFound } from "next/navigation";
import { requirePerm } from "@/lib/admin/session";
import { ruleHistory } from "@/lib/admin/data";
import { effectiveRules } from "@/lib/rules-store";
import { reviewDue } from "@/data/rules";
import { RuleForm } from "../../../forms";
import { markReviewed, resetToFile, restoreVersion } from "../../../actions";
import {
  ACTION,
  Card,
  PageHeader,
  fmtDateTime,
  fmtDay,
  secondary,
  toolName,
} from "../../../ui";

const SAVED: Record<string, string> = {
  edit: "اتحفظ، والأدوات بتستخدم القيم الجديدة دلوقتي.",
  reviewed: "اتسجّل إنها اتراجعت النهارده.",
  restored: "رجعت النسخة دي، والأدوات بتستخدمها دلوقتي.",
  reset: "رجعت لقيم ملف الكود.",
  incompatible:
    "النسخة دي مش متوافقة مع شكل القيم الحالي في الكود، فمرجعتش. انسخ منها اللي محتاجه يدوي.",
};

export default async function RulePage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ saved?: string }>;
}) {
  await requirePerm("rules");
  const [{ id }, { saved }] = await Promise.all([params, searchParams]);
  const rule = (await effectiveRules()).find((r) => r.id === id);
  if (!rule) notFound();
  const history = await ruleHistory(id);

  return (
    <>
      <PageHeader title={rule.title.ar} />
      <div className="flex flex-wrap items-center gap-3 text-sm text-stone-600">
        <span>
          آخر مراجعة {fmtDay(rule.reviewedAt)} · الجاية{" "}
          {fmtDay(reviewDue(rule))}
        </span>
        <span>
          الأدوات:{" "}
          {rule.tools.map((t, i) => (
            <span key={t}>
              {i > 0 && "، "}
              <Link
                href={`/ar/${t}`}
                target="_blank"
                className="text-teal-700 underline"
              >
                {toolName(t)}
              </Link>
            </span>
          ))}
        </span>
        <span className="rounded-full bg-stone-200 px-2 py-0.5 text-xs font-bold">
          {rule.edited ? "نسخة اللوحة" : "نسخة ملف الكود"}
        </span>
      </div>

      {saved && SAVED[saved] && (
        <p
          role="status"
          className="rounded-xl border border-teal-200 bg-teal-50 p-3 text-sm text-teal-800"
        >
          {SAVED[saved]}
        </p>
      )}

      <Card title="راجعت المصادر ومفيش تغيير؟">
        <div className="flex flex-wrap gap-3">
          <form action={markReviewed}>
            <input type="hidden" name="id" value={rule.id} />
            <button className={secondary}>سجّل إنها اتراجعت النهارده</button>
          </form>
          {rule.edited && (
            <form action={resetToFile}>
              <input type="hidden" name="id" value={rule.id} />
              <button className={secondary}>ارجع لقيم ملف الكود</button>
            </form>
          )}
        </div>
        {rule.notes && (
          <p className="mt-4 rounded-xl bg-amber-50 p-3 text-sm leading-6 text-amber-900">
            {rule.notes}
          </p>
        )}
        <ul className="mt-4 space-y-1 text-sm">
          {rule.sources.map((s) => (
            <li key={s.url}>
              <a
                href={s.url}
                target="_blank"
                rel="noopener noreferrer"
                dir="auto"
                className="text-teal-700 underline"
              >
                {s.title}
              </a>
            </li>
          ))}
        </ul>
      </Card>

      <Card title="تعديل">
        {/* a new key per version: a save, restore or reset elsewhere
            shows up here instead of the form's last typed values */}
        <RuleForm
          key={createHash("sha1").update(JSON.stringify(rule)).digest("hex")}
          v={{
            id: rule.id,
            titleAr: rule.title.ar,
            titleEn: rule.title.en,
            reviewedAt: rule.reviewedAt,
            reviewEveryMonths: rule.reviewEveryMonths,
            effectiveFrom: rule.effectiveFrom ?? "",
            sourceTitles: rule.sources.map((s) => s.title).join("\n"),
            sourceUrls: rule.sources.map((s) => s.url).join("\n"),
            methodAr: rule.method.ar.join("\n"),
            methodEn: rule.method.en.join("\n"),
            notes: rule.notes ?? "",
            data: JSON.stringify(rule.data, null, 2),
          }}
        />
      </Card>

      <Card title="السجل">
        {history.length ? (
          <ul className="divide-y divide-stone-100 text-sm">
            {history.map((h, i) => (
              <li
                key={h.id}
                className="flex flex-wrap items-center gap-x-3 gap-y-1 py-2"
              >
                <span className="text-stone-400">#{h.id}</span>
                <span className="font-bold">{ACTION[h.action]}</span>
                {h.reviewedAt && (
                  <span className="text-stone-500">
                    مراجعة {fmtDay(h.reviewedAt)}
                  </span>
                )}
                {h.note && <span dir="auto">{h.note}</span>}
                <span className="text-stone-500" dir="ltr">
                  {h.email}
                </span>
                <span className="text-stone-500">
                  {fmtDateTime(h.createdAt)}
                </span>
                {i > 0 && (
                  <form action={restoreVersion} className="ms-auto">
                    <input type="hidden" name="historyId" value={h.id} />
                    <button className="rounded-full px-3 py-1 font-bold text-teal-700 hover:bg-teal-50">
                      رجّع النسخة دي
                    </button>
                  </form>
                )}
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-stone-500">
            لسه متعدّلتش من اللوحة؛ القيم الحالية من ملف الكود.
          </p>
        )}
      </Card>
    </>
  );
}
