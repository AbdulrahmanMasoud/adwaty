"use client";

import { useEffect, useRef } from "react";
import { usePathname } from "next/navigation";

function send(t: "view" | "use", p: string, r?: string) {
  const body = JSON.stringify({ t, p, r });
  // sendBeacon survives the page closing; text/plain avoids a preflight
  if (
    !navigator.sendBeacon?.("/api/e", new Blob([body], { type: "text/plain" }))
  )
    fetch("/api/e", { method: "POST", body, keepalive: true }).catch(() => {});
}

const optedOut = () =>
  (navigator as Navigator & { globalPrivacyControl?: boolean })
    .globalPrivacyControl === true || navigator.doNotTrack === "1";

/**
 * Counts page views and, on tool pages, the first real interaction with
 * the tool ("use"). No cookies, no storage, nothing personal is sent: the
 * server keeps a per-day anonymous hash (see /api/e).
 */
export function Analytics() {
  const path = usePathname();
  const used = useRef<string | null>(null);
  const first = useRef(true);

  useEffect(() => {
    used.current = null; // a new page view can be used again
    if (optedOut()) return;
    // the referrer only means something for the page the visitor landed on
    send("view", path, first.current ? document.referrer : undefined);
    first.current = false;
  }, [path]);

  useEffect(() => {
    if (optedOut()) return;
    const onUse = (e: Event) => {
      const el = e.target as Element | null;
      if (!el?.closest?.("[data-tool-root]")) return;
      if (e.type === "click" && !el.closest("button,[role=button],a,label"))
        return;
      if (used.current === location.pathname) return;
      used.current = location.pathname;
      send("use", location.pathname);
    };
    for (const t of ["input", "change", "click"])
      document.addEventListener(t, onUse, { capture: true, passive: true });
    return () => {
      for (const t of ["input", "change", "click"])
        document.removeEventListener(t, onUse, { capture: true });
    };
  }, []);

  return null;
}
