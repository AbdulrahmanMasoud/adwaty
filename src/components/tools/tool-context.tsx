"use client";

import { createContext, useContext, type ReactNode } from "react";
import type { Dictionary } from "@/i18n/server";
import type { Locale } from "@/i18n/locales";
import { fill } from "@/i18n/format";
import type { ToolError } from "@/tools/engine/errors";

export type ToolUi = Dictionary["toolUi"];
type Ctx = { t: ToolUi; ui: Dictionary["ui"]; locale: Locale; rtl: boolean };

const ToolCtx = createContext<Ctx | null>(null);

export function ToolProvider({
  value,
  children,
}: {
  value: Ctx;
  children: ReactNode;
}) {
  return <ToolCtx.Provider value={value}>{children}</ToolCtx.Provider>;
}

export function useTool() {
  const ctx = useContext(ToolCtx);
  if (!ctx) throw new Error("useTool must be used inside ToolProvider");
  return ctx;
}

/** Translated message for a ToolError. */
export function errorMessage(t: ToolUi, e: ToolError) {
  return fill(t.errors[e.code] ?? t.errors.unknown, e.vars);
}
