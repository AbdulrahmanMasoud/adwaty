import Link from "next/link";
import { requirePerm } from "@/lib/admin/session";
import { reportsByTool, toolSettingsNow } from "@/lib/admin/data";
import { byTool, toRange } from "@/lib/admin/stats";
import ar from "@/i18n/dictionaries/ar.json";
import { CATEGORIES, TOOLS } from "@/tools";
import { cn } from "@/lib/cn";
import { RangeTabs } from "../../_components/range-tabs";
import {
  Card,
  PageHeader,
  Pill,
  Table,
  fmtNum,
  fmtPct,
  toolName,
} from "../../ui";

export const metadata = { title: "الأدوات" };

const CAT = ar.categories as Record<string, string>;

export default async function ToolsPage({
  searchParams,
}: {
  searchParams: Promise<{
    range?: string;
    cat?: string;
    q?: string;
    status?: string;
  }>;
}) {
  await requirePerm("tools");
  const sp = await searchParams;
  const range = toRange(sp.range);
  const [stats, reports, settings] = await Promise.all([
    byTool(range),
    reportsByTool(),
    toolSettingsNow(),
  ]);
  const s = new Map(stats.map((x) => [x.toolId, x]));
  const q = (sp.q ?? "").trim().toLowerCase();
  const list = TOOLS.filter(
    (t) =>
      (!sp.cat || t.category === sp.cat) &&
      (!sp.status ||
        (sp.status === "paused"
          ? settings.get(t.id)?.paused
          : t.status === sp.status)) &&
      (!q || t.id.includes(q) || toolName(t.id).toLowerCase().includes(q)),
  ).sort((a, b) => (s.get(b.id)?.views ?? 0) - (s.get(a.id)?.views ?? 0));
  const live = TOOLS.filter((t) => t.status === "live").length;
  const paused = [...settings.values()].filter((x) => x.paused).length;
  const link = (patch: Record<string, string | undefined>) => {
    const p = new URLSearchParams(
      Object.entries({
        range: String(range),
        cat: sp.cat,
        status: sp.status,
        q: sp.q,
        ...patch,
      }).filter((e): e is [string, string] => !!e[1]),
    );
    return `/admin/tools?${p}`;
  };

  return (
    <>
      <PageHeader
        title="الأدوات"
        sub={`${TOOLS.length} أداة · ${live} شغالة · ${TOOLS.length - live} قريباً${paused ? ` · ${paused} واقفة` : ""}`}
        actions={<RangeTabs base="/admin/tools" value={range} />}
      />

      <div className="mb-4 flex flex-wrap items-center gap-2">
        <form className="w-full sm:w-64">
          <input type="hidden" name="range" value={range} />
          {sp.cat && <input type="hidden" name="cat" value={sp.cat} />}
          <input
            name="q"
            defaultValue={sp.q}
            placeholder="دوّر على أداة…"
            className="h-10 w-full rounded-xl border border-stone-300 bg-white px-3"
          />
        </form>
        {[
          { k: undefined, label: "الكل" },
          { k: "live", label: "شغالة" },
          { k: "soon", label: "قريباً" },
          { k: "paused", label: "واقفة" },
        ].map((f) => (
          <Link
            key={f.label}
            href={link({ status: f.k })}
            className={cn(
              "rounded-full border px-3 py-1 text-sm font-bold",
              sp.status === f.k
                ? "border-stone-900 bg-stone-900 text-white"
                : "border-stone-300 bg-white",
            )}
          >
            {f.label}
          </Link>
        ))}
        <span className="mx-1 h-5 w-px bg-stone-300" />
        {CATEGORIES.map((c) => (
          <Link
            key={c}
            href={link({ cat: sp.cat === c ? undefined : c })}
            className={cn(
              "rounded-full border px-3 py-1 text-sm font-bold",
              sp.cat === c
                ? "border-coral bg-coral-soft text-coral-dark"
                : "border-stone-300 bg-white",
            )}
          >
            {CAT[c] ?? c}
          </Link>
        ))}
      </div>

      <Card flush>
        <Table>
          <thead>
            <tr>
              <th>الأداة</th>
              <th>القسم</th>
              <th>الحالة</th>
              <th>مشاهدات</th>
              <th>استخدام</th>
              <th>نسبة</th>
              <th>بلاغات مفتوحة</th>
            </tr>
          </thead>
          <tbody>
            {list.map((t) => {
              const st = s.get(t.id);
              const r = reports.get(t.id);
              const p = settings.get(t.id)?.paused;
              return (
                <tr key={t.id}>
                  <td>
                    <Link
                      href={`/admin/tools/${t.id}`}
                      className="font-bold hover:text-coral"
                    >
                      {toolName(t.id)}
                    </Link>
                    <span className="block text-xs text-stone-400" dir="ltr">
                      /{t.id}
                    </span>
                  </td>
                  <td className="text-stone-600">
                    {CAT[t.category] ?? t.category}
                  </td>
                  <td>
                    {p ? (
                      <Pill className="bg-amber-100 text-amber-800">واقفة</Pill>
                    ) : t.status === "live" ? (
                      <Pill className="bg-teal-100 text-teal-800">
                        شغالة{t.engine === "server" ? " · سيرفر" : ""}
                      </Pill>
                    ) : (
                      <Pill>قريباً</Pill>
                    )}
                  </td>
                  <td className="tabular-nums">{fmtNum(st?.views ?? 0)}</td>
                  <td className="tabular-nums">{fmtNum(st?.uses ?? 0)}</td>
                  <td className="tabular-nums text-stone-500">
                    {st?.views ? fmtPct((st.uses / st.views) * 100) : "—"}
                  </td>
                  <td>
                    {r?.open ? (
                      <Link href={`/admin/reports?status=open&tool=${t.id}`}>
                        <Pill className="bg-coral-soft text-coral-dark">
                          {r.open}
                        </Pill>
                      </Link>
                    ) : (
                      <span className="text-stone-300">0</span>
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </Table>
      </Card>
    </>
  );
}
