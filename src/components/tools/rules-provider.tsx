"use client";

import type { ReactNode } from "react";
import { applyRules, type RuleSet } from "@/data/rules";

/**
 * Puts the server's current rule values (dashboard edits included) in place
 * before the tool below renders, on the server and in the browser alike.
 */
export function RulesProvider({
  rules,
  children,
}: {
  rules: Pick<RuleSet, "id" | "data">[];
  children: ReactNode;
}) {
  applyRules(rules);
  return children;
}
