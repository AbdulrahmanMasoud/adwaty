import type { ReactNode } from "react";
import { requireAdmin } from "@/lib/admin/session";
import { can, type Perm } from "@/lib/admin/roles";
import { reportCounts, stillMustChange } from "@/lib/admin/data";
import { effectiveRules } from "@/lib/rules-store";
import { reviewDue } from "@/data/rules";
import { AdminFrame } from "../_components/sidebar";
import { ForcePassword } from "../forms";
import { isoDay } from "../ui";

const PERMS: Perm[] = [
  "reports",
  "analytics",
  "rules",
  "tools",
  "system",
  "team",
  "audit",
];

/** Every signed-in page: sidebar, top bar, and the checks they all need. */
export default async function AppLayout({ children }: { children: ReactNode }) {
  const admin = await requireAdmin();
  const [counts, rules] = await Promise.all([reportCounts(), effectiveRules()]);
  const today = isoDay();
  return (
    <AdminFrame
      email={admin.email}
      name={admin.name}
      role={admin.role}
      perms={PERMS.filter((p) => can(admin.role, p))}
      counts={{
        reports: (counts.new ?? 0) + (counts.checking ?? 0),
        due: can(admin.role, "rules")
          ? rules.filter((r) => reviewDue(r) <= today).length
          : 0,
      }}
    >
      {admin.mustChangePassword && (await stillMustChange(admin.id)) ? (
        <ForcePassword />
      ) : (
        children
      )}
    </AdminFrame>
  );
}
