"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { X } from "lucide-react";
import { cn } from "@/lib/cn";
import { StatusIcon, type StatusKind } from "./animated-icons";

type Toast = {
  id: number;
  kind: StatusKind;
  title: string;
  message?: string;
  ms: number;
  leaving?: boolean;
};
type Push = (t: {
  kind?: StatusKind;
  title: string;
  message?: string;
  ms?: number;
}) => void;

const ToastContext = createContext<Push>(() => {});

/** `const toast = useToast(); toast({ kind: "success", title: "Copied" })` */
export function useToast() {
  return useContext(ToastContext);
}

const TONE: Record<StatusKind, { bubble: string; bar: string }> = {
  success: { bubble: "bg-teal-50 text-teal-600", bar: "bg-teal-500" },
  error: { bubble: "bg-red-50 text-red-500", bar: "bg-red-500" },
  warn: { bubble: "bg-amber-50 text-amber-500", bar: "bg-amber-400" },
  info: { bubble: "bg-violet-50 text-violet-600", bar: "bg-violet-500" },
  soon: { bubble: "bg-violet-50 text-violet-600", bar: "bg-violet-500" },
};

export function ToastProvider({
  children,
  closeLabel,
}: {
  children: ReactNode;
  closeLabel: string;
}) {
  const [toasts, setToasts] = useState<Toast[]>([]);
  const seq = useRef(0);

  const remove = useCallback((id: number) => {
    setToasts((ts) =>
      ts.map((t) => (t.id === id ? { ...t, leaving: true } : t)),
    );
    setTimeout(() => setToasts((ts) => ts.filter((t) => t.id !== id)), 250);
  }, []);

  const push = useCallback<Push>(
    ({ kind = "info", title, message, ms = 3600 }) => {
      const id = ++seq.current;
      // the same notice again replaces the visible one instead of stacking
      setToasts((ts) => [
        ...ts
          .filter(
            (t) => t.leaving || t.title !== title || t.message !== message,
          )
          .slice(-2),
        { id, kind, title, message, ms },
      ]);
    },
    [],
  );

  return (
    <ToastContext.Provider value={push}>
      {children}
      <div
        aria-live="polite"
        className="pointer-events-none fixed inset-x-0 top-3 z-[90] flex flex-col items-center gap-2 px-3"
      >
        {toasts.map((t) => (
          <ToastItem
            key={t.id}
            toast={t}
            onClose={remove}
            closeLabel={closeLabel}
          />
        ))}
      </div>
    </ToastContext.Provider>
  );
}

function ToastItem({
  toast,
  onClose,
  closeLabel,
}: {
  toast: Toast;
  onClose: (id: number) => void;
  closeLabel: string;
}) {
  const [paused, setPaused] = useState(false);
  const resumed = useRef(false);
  useEffect(() => {
    if (paused || toast.leaving) return;
    const t = setTimeout(
      () => onClose(toast.id),
      resumed.current ? 1500 : toast.ms,
    );
    return () => clearTimeout(t);
  }, [paused, toast, onClose]);

  const tone = TONE[toast.kind];
  return (
    <div
      role={toast.kind === "error" ? "alert" : "status"}
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => {
        resumed.current = true;
        setPaused(false);
      }}
      className={cn(
        "toast pointer-events-auto relative inline-flex max-w-[min(92vw,380px)] items-center gap-2.5 overflow-hidden rounded-2xl border border-stone-200 bg-white/95 py-1.5 ps-1.5 pe-1 shadow-[0_12px_30px_-14px_rgba(28,25,23,.4)] backdrop-blur",
        toast.leaving && "toast-out",
        paused && "paused",
      )}
    >
      <span
        className={cn(
          "grid size-8 shrink-0 place-items-center rounded-xl",
          tone.bubble,
        )}
      >
        <StatusIcon kind={toast.kind} />
      </span>
      <p className="line-clamp-2 min-w-0 text-[13.5px] leading-5">
        <b>{toast.title}</b>
        {toast.message && (
          <span className="text-stone-500"> · {toast.message}</span>
        )}
      </p>
      <button
        type="button"
        aria-label={closeLabel}
        onClick={() => onClose(toast.id)}
        className="grid size-7 shrink-0 place-items-center rounded-full text-stone-400 hover:bg-stone-100"
      >
        <X className="size-3.5" />
      </button>
      <span
        className={cn(
          "toast-bar absolute inset-x-0 bottom-0 h-[2.5px] origin-right ltr:origin-left",
          tone.bar,
        )}
        style={{ animationDuration: `${toast.ms}ms` }}
      />
    </div>
  );
}

/** Inline alert for errors/warnings that should stay on the page. */
export function AlertBox({
  kind,
  title,
  message,
}: {
  kind: "error" | "warn" | "success";
  title: string;
  message?: string;
}) {
  const box = {
    error: "border-red-200 bg-red-50",
    warn: "border-amber-200 bg-amber-50",
    success: "border-teal-200 bg-teal-50",
  }[kind];
  return (
    <div
      role={kind === "error" ? "alert" : "status"}
      className={cn("flex items-start gap-3 rounded-2xl border p-4", box)}
    >
      <span
        className={cn(
          "grid size-10 shrink-0 place-items-center rounded-xl bg-white",
          TONE[kind].bubble.split(" ")[1],
        )}
      >
        <StatusIcon kind={kind} />
      </span>
      <div className="min-w-0">
        <p className="font-bold">{title}</p>
        {message && (
          <p className="text-sm leading-6 text-stone-700">{message}</p>
        )}
      </div>
    </div>
  );
}
