"use client";

import type { ComponentProps, ReactNode } from "react";
import { Copy } from "lucide-react";
import { NumberField } from "@/components/ui/fields";
import { useToast } from "@/components/ui/toast";
import { useTool } from "@/components/tools/tool-context";
import { cn } from "@/lib/cn";
import { copyText } from "@/tools/engine/files";

/** Pill button; `primary` is the coral call to action. */
export const btn = (primary = false) =>
  cn(
    "inline-flex h-12 items-center justify-center gap-2 rounded-full px-5 font-bold transition disabled:opacity-50",
    primary
      ? "bg-coral text-white hover:brightness-105"
      : "border-2 border-stone-200 bg-white hover:border-ink",
  );

/** Round icon-only button. */
export const iconBtn =
  "inline-flex size-12 shrink-0 items-center justify-center rounded-full border-2 border-stone-200 bg-white transition hover:border-ink disabled:opacity-50";

export function Panel({
  children,
  className,
}: {
  children: ReactNode;
  className?: string;
}) {
  return (
    <div
      className={cn(
        "space-y-4 rounded-3xl border border-stone-200 bg-white p-5",
        className,
      )}
    >
      {children}
    </div>
  );
}

/** Placeholder shown where a result will appear. */
export function Empty({ text }: { text: string }) {
  return (
    <div className="grid min-h-40 place-items-center rounded-3xl border-2 border-dashed border-stone-200 p-6 text-center text-stone-400">
      {text}
    </div>
  );
}

export function useCopy() {
  const { t } = useTool();
  const toast = useToast();
  return async (text: string) => {
    const ok = await copyText(text);
    toast(
      ok
        ? {
            kind: "success",
            title: t.common.copied,
            message: t.common.copiedMsg,
          }
        : { kind: "error", title: t.errors.unknown },
    );
  };
}

export function CopyButton({
  text,
  primary = true,
  label,
}: {
  text: string;
  primary?: boolean;
  label?: string;
}) {
  const { t } = useTool();
  const copy = useCopy();
  return (
    <button
      type="button"
      className={btn(primary)}
      disabled={!text}
      onClick={() => copy(text)}
    >
      <Copy className="size-4" aria-hidden="true" /> {label ?? t.common.copy}
    </button>
  );
}

/** NumberField with the stepper labels filled in. */
export function Num(
  props: Omit<ComponentProps<typeof NumberField>, "incLabel" | "decLabel">,
) {
  const { ui } = useTool();
  return (
    <NumberField incLabel={ui.increase} decLabel={ui.decrease} {...props} />
  );
}

/** Label + monospace read-only value with a copy button. */
export function OutputRow({
  label,
  value,
  dir = "ltr",
}: {
  label: string;
  value: string;
  dir?: string;
}) {
  const copy = useCopy();
  const { t } = useTool();
  return (
    <div>
      <p className="fld-label">{label}</p>
      <div className="flex items-center gap-2">
        <output
          dir={dir}
          className="fld flex min-w-0 flex-1 items-center overflow-x-auto font-mono text-sm whitespace-nowrap"
        >
          {value}
        </output>
        <button
          type="button"
          className={iconBtn}
          aria-label={`${t.common.copy}: ${label}`}
          disabled={!value}
          onClick={() => copy(value)}
        >
          <Copy className="size-4" aria-hidden="true" />
        </button>
      </div>
    </div>
  );
}
