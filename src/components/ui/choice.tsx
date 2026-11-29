"use client";

import {
  useEffect,
  useId,
  useRef,
  useState,
  type KeyboardEvent,
  type ReactNode,
} from "react";
import { Check, ChevronDown } from "lucide-react";
import { cn } from "@/lib/cn";
import { FieldLabel } from "./fields";

export type Option<V extends string> = { value: V; label: string };

type ChoiceProps<V extends string> = {
  label: ReactNode;
  value: V;
  options: readonly Option<V>[];
  onChange: (v: V) => void;
};

/**
 * One API, two looks: a few short options render as a segmented control,
 * anything longer as a custom dropdown. Same rule as the prototype.
 */
export function Choice<V extends string>(props: ChoiceProps<V>) {
  const short =
    props.options.length <= 3 &&
    props.options.every((o) => o.label.length <= 16);
  return short ? <Segmented {...props} /> : <Select {...props} />;
}

/* ---------- segmented ---------- */

export function Segmented<V extends string>({
  label,
  value,
  options,
  onChange,
}: ChoiceProps<V>) {
  const labelId = useId();
  const index = Math.max(
    0,
    options.findIndex((o) => o.value === value),
  );
  const refs = useRef<Array<HTMLButtonElement | null>>([]);

  function onKey(e: KeyboardEvent) {
    if (e.key !== "ArrowLeft" && e.key !== "ArrowRight") return;
    e.preventDefault();
    const rtl = getComputedStyle(e.currentTarget).direction === "rtl";
    const forward = (e.key === "ArrowLeft") === rtl;
    const next = (index + (forward ? 1 : -1) + options.length) % options.length;
    onChange(options[next].value);
    refs.current[next]?.focus();
  }

  return (
    <div>
      <span id={labelId} className="fld-label">
        {label}
      </span>
      <div
        role="radiogroup"
        aria-labelledby={labelId}
        className="seg"
        style={{ ["--n" as string]: options.length, ["--i" as string]: index }}
        onKeyDown={onKey}
      >
        <span className="seg-pill" aria-hidden="true" />
        {options.map((o, i) => (
          <button
            key={o.value}
            ref={(el) => {
              refs.current[i] = el;
            }}
            type="button"
            role="radio"
            aria-checked={i === index}
            tabIndex={i === index ? 0 : -1}
            className={cn(i === index && "on")}
            onClick={() => onChange(o.value)}
          >
            {o.label}
          </button>
        ))}
      </div>
    </div>
  );
}

/* ---------- dropdown ---------- */

export function Select<V extends string>({
  label,
  value,
  options,
  onChange,
}: ChoiceProps<V>) {
  const id = useId();
  const listId = `${id}-list`;
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(-1);
  const [up, setUp] = useState(false);
  const wrap = useRef<HTMLDivElement>(null);
  const btn = useRef<HTMLButtonElement>(null);
  const selected = Math.max(
    0,
    options.findIndex((o) => o.value === value),
  );

  useEffect(() => {
    if (!open) return;
    const close = (e: MouseEvent) => {
      if (!wrap.current?.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("mousedown", close);
    return () => document.removeEventListener("mousedown", close);
  }, [open]);

  function show() {
    const r = btn.current?.getBoundingClientRect();
    if (r) {
      const below = window.innerHeight - r.bottom;
      setUp(below < Math.min(300, options.length * 46 + 16) && r.top > below);
    }
    setActive(selected);
    setOpen(true);
  }

  function pick(i: number) {
    onChange(options[i].value);
    setOpen(false);
    btn.current?.focus();
  }

  function onKey(e: KeyboardEvent<HTMLButtonElement>) {
    const n = options.length;
    if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      e.preventDefault();
      if (!open) return show();
      setActive((a) => (a + (e.key === "ArrowDown" ? 1 : -1) + n) % n);
    } else if ((e.key === "Enter" || e.key === " ") && open && active >= 0) {
      e.preventDefault();
      pick(active);
    } else if (e.key === "Escape" || e.key === "Tab") {
      setOpen(false);
    }
  }

  return (
    <div>
      <FieldLabel htmlFor={id}>{label}</FieldLabel>
      <div ref={wrap} className={cn("dd relative", open && "open", up && "up")}>
        <button
          ref={btn}
          id={id}
          type="button"
          className="fld dd-btn"
          aria-haspopup="listbox"
          aria-expanded={open}
          aria-controls={listId}
          aria-activedescendant={
            open && active >= 0 ? `${id}-o${active}` : undefined
          }
          onClick={() => (open ? setOpen(false) : show())}
          onKeyDown={onKey}
        >
          <span className="truncate">{options[selected]?.label}</span>
          <ChevronDown className="dd-chev size-4" />
        </button>
        <ul id={listId} role="listbox" className="dd-pop" aria-labelledby={id}>
          {options.map((o, i) => (
            <li
              key={o.value}
              id={`${id}-o${i}`}
              role="option"
              aria-selected={i === selected}
              className={cn(
                "dd-opt",
                i === selected && "sel",
                i === active && "act",
              )}
              onMouseMove={() => setActive(i)}
              onClick={() => pick(i)}
            >
              <span>{o.label}</span>
              <Check className="dd-ck size-4" />
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}
