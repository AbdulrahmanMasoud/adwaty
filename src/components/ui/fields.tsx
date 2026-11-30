"use client";

import {
  useId,
  type InputHTMLAttributes,
  type ReactNode,
  type ComponentProps,
} from "react";
import { Minus, Plus } from "lucide-react";
import { cn } from "@/lib/cn";

/* ---------- label ---------- */

export function FieldLabel({
  htmlFor,
  children,
  aside,
}: {
  htmlFor?: string;
  children: ReactNode;
  aside?: ReactNode;
}) {
  return (
    <label htmlFor={htmlFor} className="fld-label">
      <span>{children}</span>
      {aside}
    </label>
  );
}

/* ---------- text ---------- */

type TextFieldProps = InputHTMLAttributes<HTMLInputElement> & {
  label?: ReactNode;
};

export function TextField({ label, id, className, ...props }: TextFieldProps) {
  const auto = useId();
  const fid = id ?? auto;
  return (
    <div>
      {label && <FieldLabel htmlFor={fid}>{label}</FieldLabel>}
      <input id={fid} className={cn("fld", className)} {...props} />
    </div>
  );
}

type TextAreaProps = ComponentProps<"textarea"> & {
  label?: ReactNode;
};

export function TextArea({ label, id, className, ...props }: TextAreaProps) {
  const auto = useId();
  const fid = id ?? auto;
  return (
    <div>
      {label && <FieldLabel htmlFor={fid}>{label}</FieldLabel>}
      <textarea id={fid} className={cn("fld", className)} {...props} />
    </div>
  );
}

/* ---------- number with stepper ---------- */

export function NumberField({
  label,
  value,
  onChange,
  step = 1,
  min = 0,
  max,
  unit,
  placeholder,
  incLabel,
  decLabel,
  decimal = false,
}: {
  label: ReactNode;
  value: number | "";
  onChange: (v: number | "") => void;
  step?: number;
  min?: number;
  max?: number;
  unit?: string;
  placeholder?: string;
  incLabel: string;
  decLabel: string;
  /** allow fractions (shows the decimal keypad on phones) */
  decimal?: boolean;
}) {
  const id = useId();
  const clamp = (n: number) => Math.min(max ?? Infinity, Math.max(min, n));
  const bump = (dir: 1 | -1) => {
    const base = value === "" ? Number(placeholder) || 0 : value;
    onChange(clamp(base + dir * step));
  };
  return (
    <div>
      <FieldLabel htmlFor={id}>{label}</FieldLabel>
      <div className="fld num flex items-center gap-1 px-1.5!">
        <button type="button" onClick={() => bump(1)} aria-label={incLabel}>
          <Plus className="size-4" />
        </button>
        <input
          id={id}
          type="number"
          inputMode={decimal ? "decimal" : "numeric"}
          step={decimal ? "any" : step}
          value={value}
          min={min}
          max={max}
          placeholder={placeholder}
          onChange={(e) =>
            onChange(e.target.value === "" ? "" : clamp(Number(e.target.value)))
          }
          className="min-w-0 flex-1 bg-transparent text-center text-base font-bold outline-none"
        />
        {unit && (
          <span className="text-xs font-bold text-stone-400">{unit}</span>
        )}
        <button type="button" onClick={() => bump(-1)} aria-label={decLabel}>
          <Minus className="size-4" />
        </button>
      </div>
    </div>
  );
}

/* ---------- range ---------- */

export function RangeField({
  label,
  value,
  onChange,
  min = 0,
  max = 100,
  step = 1,
  unit = "%",
  display,
}: {
  label: ReactNode;
  value: number;
  onChange: (v: number) => void;
  min?: number;
  max?: number;
  step?: number;
  unit?: string;
  /** chip text instead of value + unit, e.g. a formatted time */
  display?: string;
}) {
  const id = useId();
  const p = ((value - min) / (max - min)) * 100;
  return (
    <div>
      <FieldLabel
        htmlFor={id}
        aside={
          <output htmlFor={id} className="val-chip">
            {display ?? `${value}${unit}`}
          </output>
        }
      >
        {label}
      </FieldLabel>
      <input
        id={id}
        type="range"
        className="rng"
        min={min}
        max={max}
        step={step}
        value={value}
        style={{ ["--p" as string]: `${p}%` }}
        onChange={(e) => onChange(Number(e.target.value))}
      />
    </div>
  );
}

/* ---------- toggle ---------- */

export function Toggle({
  label,
  checked,
  onChange,
}: {
  label: ReactNode;
  checked: boolean;
  onChange: (v: boolean) => void;
}) {
  return (
    <label className="tgl-row">
      <span>{label}</span>
      <input
        type="checkbox"
        role="switch"
        className="tgl"
        checked={checked}
        onChange={(e) => onChange(e.target.checked)}
      />
    </label>
  );
}

/* ---------- color ---------- */

export function ColorField({
  label,
  value,
  onChange,
}: {
  label: ReactNode;
  value: string;
  onChange: (v: string) => void;
}) {
  const id = useId();
  return (
    <div>
      <FieldLabel htmlFor={id}>{label}</FieldLabel>
      <label className="fld flex cursor-pointer items-center gap-3">
        <input
          id={id}
          type="color"
          className="sw"
          value={value}
          onChange={(e) => onChange(e.target.value)}
        />
        <span dir="ltr" className="font-mono text-sm font-bold uppercase">
          {value}
        </span>
      </label>
    </div>
  );
}
