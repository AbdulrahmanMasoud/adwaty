import Link from "next/link";
import { requirePerm } from "@/lib/admin/session";
import { listReports } from "@/lib/admin/data";
import { cn } from "@/lib/cn";
import {
  Badge,
  Card,
  STATUS,
  PageHeader,
  fmtDateTime,
  toolName,
} from "../../ui";

export const metadata = { title: "البلاغات" };

const FILTERS = [
  { value: "open", label: "المفتوحة" },
  ...Object.entries(STATUS).map(([value, s]) => ({ value, label: s.label })),
  { value: "", label: "الكل" },
];

export default async function ReportsPage({
  searchParams,
}: {
  searchParams: Promise<{ status?: string; tool?: string }>;
}) {
  await requirePerm("reports");
  const { status = "open", tool } = await searchParams;
  const rows = await listReports({ status: status || undefined, tool });
  const href = (s: string) =>
    `/admin/reports?status=${s}${tool ? `&tool=${tool}` : ""}`;

  return (
    <>
      <PageHeader title="البلاغات" />
      <nav className="flex flex-wrap gap-2">
        {FILTERS.map((f) => (
          <Link
            key={f.value}
            href={href(f.value)}
            className={cn(
              "rounded-full border px-3 py-1 text-sm font-bold",
              status === f.value
                ? "border-coral bg-coral text-white"
                : "border-stone-300 bg-white hover:bg-stone-100",
            )}
          >
            {f.label}
          </Link>
        ))}
        {tool && (
          <Link
            href={`/admin/reports?status=${status}`}
            className="rounded-full bg-stone-200 px-3 py-1 text-sm font-bold"
          >
            {toolName(tool)} ✕
          </Link>
        )}
      </nav>
      <Card>
        {rows.length ? (
          <ul className="divide-y divide-stone-100">
            {rows.map((r) => (
              <li key={r.id}>
                <Link
                  href={`/admin/reports/${r.id}`}
                  className="flex flex-col gap-1 py-3 hover:bg-stone-50 sm:flex-row sm:items-center sm:gap-3"
                >
                  <span className="text-sm text-stone-400">#{r.id}</span>
                  <span className="font-bold">{toolName(r.toolId)}</span>
                  <span
                    className="line-clamp-1 flex-1 text-stone-600"
                    dir="auto"
                  >
                    {r.message}
                  </span>
                  <Badge status={r.status} />
                  <span className="text-sm text-stone-500">
                    {fmtDateTime(r.createdAt)}
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-stone-500">مفيش بلاغات هنا.</p>
        )}
      </Card>
    </>
  );
}
