"use client";

import type { ReactNode } from "react";
import { useToast } from "@/components/ui/toast";

/** A placeholder action for pages that don't exist yet. */
export function SoonButton({
  children,
  className,
  title,
  message,
}: {
  children: ReactNode;
  className?: string;
  title: string;
  message: string;
}) {
  const toast = useToast();
  return (
    <button
      type="button"
      className={className}
      onClick={() => toast({ kind: "soon", title, message })}
    >
      {children}
    </button>
  );
}
