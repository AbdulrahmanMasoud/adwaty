import Link from "next/link";
import { requirePerm } from "@/lib/admin/session";
import { auditLog, teamList } from "@/lib/admin/data";
import { AUDIT_LABEL } from "@/lib/admin/audit";
import { cn } from "@/lib/cn";
import { Card, Empty, PageHeader, Table, fmtDateTime } from "../../ui";

export const metadata = { title: "سجل النشاط" };

export default async function ActivityPage({
  searchParams,
}: {
  searchParams: Promise<{ user?: string }>;
}) {
  await requirePerm("audit");
  const user = Number((await searchParams).user) || undefined;
  const [rows, team] = await Promise.all([auditLog({ user }), teamList()]);
  return (
    <>
      <PageHeader
        title="سجل النشاط"
        sub="كل حاجة اتعملت في اللوحة: مين، وإمتى، ومنين."
      />
      <div className="mb-4 flex flex-wrap gap-2">
        {[{ id: undefined, email: "الكل" }, ...team].map((u) => (
          <Link
            key={u.email}
            href={u.id ? `/admin/activity?user=${u.id}` : "/admin/activity"}
            className={cn(
              "rounded-full border px-3 py-1 text-sm font-bold",
              user === u.id
                ? "border-stone-900 bg-stone-900 text-white"
                : "border-stone-300 bg-white",
            )}
            dir="auto"
          >
            {u.email}
          </Link>
        ))}
      </div>
      <Card flush>
        {rows.length ? (
          <Table>
            <thead>
              <tr>
                <th>الوقت</th>
                <th>مين</th>
                <th>عمل إيه</th>
                <th>على</th>
                <th>IP</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.id}>
                  <td className="whitespace-nowrap text-stone-500">
                    {fmtDateTime(r.ts)}
                  </td>
                  <td dir="ltr" className="text-end">
                    {r.email ?? "—"}
                  </td>
                  <td className="font-bold">
                    {AUDIT_LABEL[r.action] ?? r.action}
                  </td>
                  <td dir="auto">
                    {r.target}
                    {r.detail && (
                      <span className="block text-xs text-stone-400" dir="ltr">
                        {JSON.stringify(r.detail)}
                      </span>
                    )}
                  </td>
                  <td dir="ltr" className="text-xs text-stone-400">
                    {r.ip}
                  </td>
                </tr>
              ))}
            </tbody>
          </Table>
        ) : (
          <Empty>لسه مفيش نشاط.</Empty>
        )}
      </Card>
    </>
  );
}
