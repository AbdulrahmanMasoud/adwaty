/**
 * Small animated SVGs used across the UI. Pure markup + CSS classes
 * (see globals.css → "animated icons"), so they work in Server and
 * Client Components and stop moving under prefers-reduced-motion.
 */

export type StatusKind = "success" | "error" | "warn" | "info" | "soon";

export function StatusIcon({
  kind,
  className,
}: {
  kind: StatusKind;
  className?: string;
}) {
  const cls = `ai ai-${kind} ${className ?? ""}`;
  switch (kind) {
    case "success":
      return (
        <svg viewBox="0 0 48 48" className={cls} aria-hidden="true">
          <circle cx="24" cy="24" r="20" pathLength={1} className="ai-ring" />
          <path d="M15 24.5l6 6 12-13" pathLength={1} className="ai-mark" />
        </svg>
      );
    case "error":
      return (
        <svg viewBox="0 0 48 48" className={cls} aria-hidden="true">
          <circle cx="24" cy="24" r="20" pathLength={1} className="ai-ring" />
          <path d="M17 17l14 14" pathLength={1} className="ai-mark" />
          <path d="M31 17L17 31" pathLength={1} className="ai-mark ai-d2" />
        </svg>
      );
    case "warn":
      return (
        <svg viewBox="0 0 48 48" className={cls} aria-hidden="true">
          <path
            d="M24 6L44 41H4z"
            pathLength={1}
            className="ai-ring"
            strokeLinejoin="round"
          />
          <path d="M24 19v10" pathLength={1} className="ai-mark" />
          <circle cx="24" cy="35" r="1.8" className="ai-dot" />
        </svg>
      );
    case "soon":
      return (
        <svg viewBox="0 0 48 48" className={cls} aria-hidden="true">
          <circle cx="24" cy="24" r="20" pathLength={1} className="ai-ring" />
          <path d="M24 13v11" className="ai-hand" />
          <path d="M24 24l7 4" className="ai-hand2" />
        </svg>
      );
    default:
      return (
        <svg viewBox="0 0 48 48" className={cls} aria-hidden="true">
          <circle cx="24" cy="24" r="20" pathLength={1} className="ai-ring" />
          <circle cx="24" cy="15.5" r="2.2" className="ai-dot" />
          <path d="M24 22v12" pathLength={1} className="ai-mark" />
        </svg>
      );
  }
}

export function UploadAnim({ size = 52 }: { size?: number }) {
  return (
    <svg
      viewBox="0 0 64 64"
      width={size}
      height={size}
      className="up-anim"
      fill="none"
      stroke="currentColor"
      strokeWidth="3.5"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M14 38v8a6 6 0 0 0 6 6h24a6 6 0 0 0 6-6v-8" />
      <g className="up-arrow">
        <path d="M32 40V14" />
        <path d="M22 23l10-10 10 10" />
      </g>
    </svg>
  );
}

export function ProcessAnim({ size = 44 }: { size?: number }) {
  return (
    <svg
      viewBox="0 0 64 64"
      width={size}
      height={size}
      fill="none"
      stroke="var(--color-coral)"
      strokeWidth="3.2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path
        d="M18 8h20l10 10v36a3 3 0 0 1-3 3H18a3 3 0 0 1-3-3V11a3 3 0 0 1 3-3z"
        fill="#fff"
      />
      <path d="M38 8v10h10" />
      <path d="M22 30h20M22 38h20M22 46h12" stroke="#e7e5e4" />
      <path d="M19 28h26" className="scan" strokeWidth="3" />
      <path
        d="M51 6l1.5 4 4 1.5-4 1.5L51 17l-1.5-4-4-1.5 4-1.5z"
        fill="#fbbf24"
        stroke="none"
        className="twinkle"
      />
    </svg>
  );
}

export function ClockAnim({ size = 64 }: { size?: number }) {
  return (
    <svg
      viewBox="0 0 64 64"
      width={size}
      height={size}
      fill="none"
      strokeLinecap="round"
      aria-hidden="true"
    >
      <circle
        cx="32"
        cy="34"
        r="22"
        fill="#fff7ee"
        stroke="#1c1917"
        strokeWidth="3.5"
      />
      <path d="M26 6h12M32 6v6" stroke="#1c1917" strokeWidth="3.5" />
      <path
        d="M32 34V20"
        stroke="#ff5a36"
        strokeWidth="3.5"
        className="hand-slow"
      />
      <path
        d="M32 34V24"
        stroke="#1c1917"
        strokeWidth="3.5"
        className="hand-fast"
      />
      <circle cx="32" cy="34" r="3" fill="#1c1917" />
    </svg>
  );
}

export function SearchEmptyAnim({ size = 56 }: { size?: number }) {
  return (
    <svg
      viewBox="0 0 64 64"
      width={size}
      height={size}
      fill="none"
      stroke="currentColor"
      strokeWidth="3.5"
      strokeLinecap="round"
      className="wobble"
      aria-hidden="true"
    >
      <circle cx="28" cy="28" r="14" />
      <path d="M38 38l12 12" />
      <path d="M23 26h.01M33 26h.01" strokeWidth="4.5" />
      <path d="M23 33q5-3 10 0" />
    </svg>
  );
}
