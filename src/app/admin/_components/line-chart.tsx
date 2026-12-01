"use client";

import { useEffect, useId, useRef, useState } from "react";

type Point = { day: string; value: number };

const fmtDay = new Intl.DateTimeFormat("ar-EG-u-nu-latn", {
  day: "numeric",
  month: "short",
  timeZone: "UTC",
});
const fmtN = new Intl.NumberFormat("en-US");
const label = (iso: string) => fmtDay.format(new Date(`${iso}T00:00:00Z`));

/** Round the top of the axis to a friendly number. */
function niceMax(v: number) {
  if (v <= 4) return 4;
  const p = 10 ** Math.floor(Math.log10(v));
  const n = v / p;
  return (n <= 1 ? 1 : n <= 2 ? 2 : n <= 2.5 ? 2.5 : n <= 5 ? 5 : 10) * p;
}

/**
 * One series over days: 2px line, soft area, recessive grid, a crosshair and
 * tooltip on hover/touch. The table under it carries the same numbers for
 * screen readers.
 */
export function LineChart({
  points,
  name,
  height = 220,
}: {
  points: Point[];
  name: string;
  height?: number;
}) {
  const id = useId();
  const box = useRef<SVGSVGElement>(null);
  const [hover, setHover] = useState<number | null>(null);
  const wrap = useRef<HTMLElement>(null);
  // draw at the real width so labels stay 11px on phones too
  const [W, setW] = useState(720);
  useEffect(() => {
    const el = wrap.current;
    if (!el) return;
    const ro = new ResizeObserver(([e]) =>
      setW(Math.max(280, Math.round(e.contentRect.width))),
    );
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  const H = height;
  // RTL: time runs right → left, the value axis sits on the right
  const pad = { t: 12, r: 44, b: 26, l: 30 };
  const iw = W - pad.l - pad.r;
  const ih = H - pad.t - pad.b;
  const max = niceMax(Math.max(0, ...points.map((p) => p.value)));
  const x = (i: number) =>
    pad.l + (points.length <= 1 ? iw / 2 : (1 - i / (points.length - 1)) * iw);
  const y = (v: number) => pad.t + ih - (v / max) * ih;
  const line = points
    .map((p, i) => `${i ? "L" : "M"}${x(i)},${y(p.value)}`)
    .join("");
  const area = `${line}L${x(points.length - 1)},${pad.t + ih}L${x(0)},${pad.t + ih}Z`;
  const ticks = [0, 0.25, 0.5, 0.75, 1].map((k) => k * max);
  const every = Math.max(
    1,
    Math.ceil(points.length / Math.max(3, Math.floor(W / 110))),
  );

  const onMove = (clientX: number) => {
    const r = box.current?.getBoundingClientRect();
    if (!r || !points.length) return;
    const px = ((clientX - r.left) / r.width) * W;
    const i = Math.round((1 - (px - pad.l) / iw) * (points.length - 1));
    setHover(Math.max(0, Math.min(points.length - 1, i)));
  };

  const h = hover != null ? points[hover] : null;
  return (
    <figure ref={wrap} className="relative">
      <svg
        ref={box}
        viewBox={`0 0 ${W} ${H}`}
        className="w-full touch-pan-y select-none"
        role="img"
        aria-label={name}
        onPointerMove={(e) => onMove(e.clientX)}
        onPointerDown={(e) => onMove(e.clientX)}
        onPointerLeave={() => setHover(null)}
      >
        <defs>
          <linearGradient id={`${id}-fill`} x1="0" x2="0" y1="0" y2="1">
            <stop offset="0" stopColor="#e4432a" stopOpacity="0.16" />
            <stop offset="1" stopColor="#e4432a" stopOpacity="0" />
          </linearGradient>
        </defs>
        {ticks.map((t) => (
          <g key={t}>
            <line
              x1={pad.l}
              x2={W - pad.r}
              y1={y(t)}
              y2={y(t)}
              stroke="#e7e5e4"
              strokeDasharray={t ? "3 4" : undefined}
            />
            <text
              x={W - pad.r + 8}
              y={y(t)}
              dy="0.32em"
              textAnchor="start"
              className="fill-stone-400 text-[11px]"
            >
              {fmtN.format(t)}
            </text>
          </g>
        ))}
        {points.map((p, i) =>
          i % every === 0 || i === points.length - 1 ? (
            <text
              key={p.day}
              x={x(i)}
              y={H - 6}
              textAnchor="middle"
              className="fill-stone-400 text-[11px]"
            >
              {label(p.day)}
            </text>
          ) : null,
        )}
        <path d={area} fill={`url(#${id}-fill)`} />
        <path
          d={line}
          fill="none"
          stroke="#e4432a"
          strokeWidth="2"
          strokeLinejoin="round"
          strokeLinecap="round"
          vectorEffect="non-scaling-stroke"
        />
        {h && hover != null && (
          <g>
            <line
              x1={x(hover)}
              x2={x(hover)}
              y1={pad.t}
              y2={pad.t + ih}
              stroke="#a8a29e"
              strokeDasharray="2 3"
            />
            <circle
              cx={x(hover)}
              cy={y(h.value)}
              r="5"
              fill="#e4432a"
              stroke="#fff"
              strokeWidth="2"
            />
          </g>
        )}
      </svg>
      {h && hover != null && (
        <div
          className="pointer-events-none absolute top-0 z-10 -translate-x-1/2 rounded-lg bg-stone-900 px-2.5 py-1.5 text-xs whitespace-nowrap text-white shadow-lg"
          style={{
            left: `${Math.min(88, Math.max(12, (x(hover) / W) * 100))}%`,
          }}
        >
          <span className="text-stone-300">{label(h.day)}</span>{" "}
          <b className="tabular-nums">{fmtN.format(h.value)}</b> {name}
        </div>
      )}
      <table className="sr-only">
        <caption>{name}</caption>
        <tbody>
          {points.map((p) => (
            <tr key={p.day}>
              <th>{p.day}</th>
              <td>{p.value}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </figure>
  );
}
