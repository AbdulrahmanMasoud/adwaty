/** What each dashboard role may do. Owners can do everything. */
export type Role = "owner" | "editor" | "support";
export type Perm =
  "reports" | "analytics" | "rules" | "tools" | "system" | "team" | "audit";

const ALLOW: Record<Role, readonly Perm[]> = {
  owner: ["reports", "analytics", "rules", "tools", "system", "team", "audit"],
  editor: ["reports", "analytics", "rules", "tools", "system"],
  support: ["reports", "analytics"],
};

export const can = (role: Role, perm: Perm) => ALLOW[role].includes(perm);

export const ROLE_LABEL: Record<Role, string> = {
  owner: "مالك",
  editor: "محرر",
  support: "دعم",
};

export const ROLE_HINT: Record<Role, string> = {
  owner: "كل حاجة، ومنها الفريق وسجل النشاط",
  editor: "القواعد والأدوات والبلاغات والأناليتكس وحالة السيرفر",
  support: "البلاغات والأناليتكس بس",
};
