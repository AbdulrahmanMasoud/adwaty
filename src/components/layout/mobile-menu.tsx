"use client";

import {
  useCallback,
  useEffect,
  useRef,
  useState,
  useSyncExternalStore,
  type ReactNode,
} from "react";
import { createPortal } from "react-dom";
import { usePathname } from "next/navigation";
import { Menu, X } from "lucide-react";
import { cn } from "@/lib/cn";

/**
 * Drawer shell. The menu content is rendered on the server and passed
 * as children; this component only handles open/close, focus and scroll.
 */
export function MobileMenu({
  children,
  header,
  openLabel,
  closeLabel,
  className,
}: {
  children: ReactNode;
  header: ReactNode;
  openLabel: string;
  closeLabel: string;
  className?: string;
}) {
  const [open, setOpen] = useState(false);
  const panel = useRef<HTMLElement>(null);
  const opener = useRef<HTMLButtonElement>(null);
  const closer = useRef<HTMLButtonElement>(null);
  const pathname = usePathname();
  // true on the client only, without a hydration mismatch
  const mounted = useSyncExternalStore(
    noop,
    () => true,
    () => false,
  );

  const close = useCallback(() => {
    setOpen(false);
    opener.current?.focus();
  }, []);

  // Close when the route changes (a link inside the drawer was followed)
  const [lastPath, setLastPath] = useState(pathname);
  if (pathname !== lastPath) {
    setLastPath(pathname);
    if (open) setOpen(false);
  }

  useEffect(() => {
    if (!open) return;
    document.body.style.overflow = "hidden";
    closer.current?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") close();
      if (e.key !== "Tab" || !panel.current) return;
      const items = [
        ...panel.current.querySelectorAll<HTMLElement>("a,button,input"),
      ].filter((x) => x.offsetParent);
      const first = items[0];
      const last = items.at(-1);
      if (e.shiftKey && document.activeElement === first) {
        e.preventDefault();
        last?.focus();
      } else if (!e.shiftKey && document.activeElement === last) {
        e.preventDefault();
        first?.focus();
      }
    };
    document.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = "";
      document.removeEventListener("keydown", onKey);
    };
  }, [open, close]);

  return (
    <>
      <button
        ref={opener}
        type="button"
        aria-label={openLabel}
        aria-expanded={open}
        onClick={() => setOpen(true)}
        className={cn(
          "grid size-11 place-items-center rounded-full border border-stone-200 bg-white",
          className,
        )}
      >
        <Menu className="size-5" />
      </button>

      {mounted &&
        createPortal(
          <div className={cn("drawer", open && "open")}>
            <div
              aria-hidden="true"
              onClick={close}
              className={cn(
                "fixed inset-0 z-[70] bg-ink/50 backdrop-blur-[2px] transition-opacity duration-300",
                open ? "opacity-100" : "pointer-events-none opacity-0",
              )}
            />
            <nav
              ref={panel}
              aria-label={openLabel}
              aria-hidden={!open}
              className={cn(
                "drawer-panel fixed inset-y-0 start-0 z-[71] flex w-[88vw] max-w-sm flex-col bg-cream shadow-2xl",
                !open && "ltr:-translate-x-full rtl:translate-x-full",
              )}
              onClick={(e) => {
                if ((e.target as HTMLElement).closest("a")) setOpen(false);
              }}
            >
              <div className="flex h-16 shrink-0 items-center justify-between border-b border-stone-200/70 px-4">
                {header}
                <button
                  ref={closer}
                  type="button"
                  aria-label={closeLabel}
                  onClick={close}
                  className="grid size-11 place-items-center rounded-full border border-stone-200 bg-white"
                >
                  <X className="size-5" />
                </button>
              </div>
              <div className="flex-1 overflow-y-auto px-4 pb-6">{children}</div>
            </nav>
          </div>,
          document.body,
        )}
    </>
  );
}

const noop = () => () => {};
