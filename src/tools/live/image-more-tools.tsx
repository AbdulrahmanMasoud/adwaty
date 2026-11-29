"use client";

import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type PointerEvent as RPointerEvent,
} from "react";
import { Download, Trash2, Undo2 } from "lucide-react";
import { Choice, Segmented } from "@/components/ui/choice";
import {
  ColorField,
  RangeField,
  TextArea,
  TextField,
  Toggle,
} from "@/components/ui/fields";
import { useToast } from "@/components/ui/toast";
import { FileTool } from "@/components/tools/file-tool";
import { useTool } from "@/components/tools/tool-context";
import { fill, formatNumber } from "@/i18n/format";
import { cn } from "@/lib/cn";
import { ToolError } from "@/tools/engine/errors";
import { baseName, isImage, saveFile } from "@/tools/engine/files";
import { decode, result, toBlob } from "@/tools/engine/image-edit";
import {
  avatar,
  drawText,
  loadDisplayFont,
  makeGif,
  obscure,
  scaled,
  sharpen,
  splitGrid,
  type Area,
  type AvatarOpts,
  type TextOpts,
} from "@/tools/engine/image-more";
import { zipFiles } from "@/tools/engine/pdf-read";
import { btn, Num, Panel } from "./shared";

const IMG = { kind: "image" as const, accept: isImage, acceptAttr: "image/*" };
const PREVIEW = 900;

/** Decoded first file, closed when it changes. */
function useBitmap(file: File | undefined) {
  const [bmp, setBmp] = useState<ImageBitmap | null>(null);
  useEffect(() => {
    let cancelled = false;
    let made: ImageBitmap | null = null;
    if (!file) return;
    decode(file)
      .then((b) => {
        made = b;
        if (cancelled) b.close();
        else setBmp(b);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
      setBmp(null);
      made?.close();
    };
  }, [file]);
  return bmp;
}

function useFirstFile() {
  const [file, setFile] = useState<File | undefined>();
  const onFilesChange = useCallback((f: File[]) => setFile(f[0]), []);
  return [file, onFilesChange] as const;
}

/** Canvas that shows what `draw` returns; pointer handlers get positions as fractions. */
function Stage({
  draw,
  deps,
  onPoint,
  overlay,
  checker,
  cursor = "default",
}: {
  draw: () => HTMLCanvasElement | null;
  deps: unknown[];
  onPoint?: {
    down?: (p: { x: number; y: number }) => void;
    move?: (p: { x: number; y: number }) => void;
    up?: (p: { x: number; y: number }) => void;
  };
  overlay?: React.ReactNode;
  checker?: boolean;
  cursor?: "default" | "crosshair" | "move";
}) {
  const ref = useRef<HTMLCanvasElement>(null);
  const down = useRef(false);
  useEffect(() => {
    const id = requestAnimationFrame(() => {
      const src = draw();
      const el = ref.current;
      if (!src || !el) return;
      el.width = src.width;
      el.height = src.height;
      el.getContext("2d")!.drawImage(src, 0, 0);
      src.width = src.height = 0;
    });
    return () => cancelAnimationFrame(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- `deps` lists what `draw` reads
  }, deps);
  const at = (e: RPointerEvent) => {
    const r = ref.current!.getBoundingClientRect();
    return {
      x: Math.min(1, Math.max(0, (e.clientX - r.left) / r.width)),
      y: Math.min(1, Math.max(0, (e.clientY - r.top) / r.height)),
    };
  };
  return (
    <div
      className={cn(
        "rounded-3xl border border-stone-200 p-4",
        checker
          ? "bg-[conic-gradient(#f5f5f4_25%,#fff_0_50%,#f5f5f4_0_75%,#fff_0)] bg-[length:20px_20px]"
          : "bg-white",
      )}
    >
      <div
        dir="ltr"
        className={cn(
          "relative mx-auto w-fit max-w-full touch-none select-none",
          cursor === "crosshair" && "cursor-crosshair",
          cursor === "move" && "cursor-move",
        )}
        onPointerDown={(e) => {
          if (!onPoint) return;
          e.currentTarget.setPointerCapture(e.pointerId);
          down.current = true;
          onPoint.down?.(at(e));
        }}
        onPointerMove={(e) => down.current && onPoint?.move?.(at(e))}
        onPointerUp={(e) => {
          if (!down.current) return;
          down.current = false;
          onPoint?.up?.(at(e));
        }}
      >
        <canvas
          ref={ref}
          className="block max-h-[70vh] w-auto max-w-full rounded-lg"
        />
        {overlay}
      </div>
    </div>
  );
}

/* ================= Split into a grid ================= */

export function ImageSplitter() {
  const { t, locale } = useTool();
  const s = t.imageSplitter;
  const [file, onFilesChange] = useFirstFile();
  const bmp = useBitmap(file);
  const [rows, setRows] = useState<number | "">(1);
  const [cols, setCols] = useState<number | "">(3);
  const r = rows === "" ? 1 : rows;
  const k = cols === "" ? 1 : cols;
  const presets: [string, number, number][] = [
    ["1×2", 1, 2],
    ["1×3", 1, 3],
    ["2×2", 2, 2],
    ["3×3", 3, 3],
  ];
  return (
    <FileTool
      {...IMG}
      multiple={false}
      onFilesChange={onFilesChange}
      run={async ([f]) => {
        const src = await decode(f);
        const tiles = splitGrid(src, r, k);
        src.close();
        const list = [];
        for (const tile of tiles) {
          const blob = await toBlob(tile.c, "image/png");
          tile.c.width = tile.c.height = 0;
          list.push({
            blob,
            name: `${baseName(f.name)}-${tile.r + 1}-${tile.k + 1}.png`,
            note: fill(s.tile, {
              r: formatNumber(locale, tile.r + 1),
              c: formatNumber(locale, tile.k + 1),
            }),
          });
        }
        if (list.length < 2) return list;
        const zip = await zipFiles(list, `${baseName(f.name)}-tiles.zip`);
        return [
          {
            ...zip,
            note: fill(s.all, { n: formatNumber(locale, list.length) }),
          },
          ...list,
        ];
      }}
      preview={
        bmp && (
          <Stage
            deps={[bmp, r, k]}
            draw={() => {
              const c = scaled(bmp, PREVIEW);
              const x = c.getContext("2d")!;
              x.strokeStyle = "#ff5a36";
              x.lineWidth = 3;
              x.setLineDash([10, 8]);
              for (let i = 1; i < k; i++) {
                x.beginPath();
                x.moveTo((c.width * i) / k, 0);
                x.lineTo((c.width * i) / k, c.height);
                x.stroke();
              }
              for (let i = 1; i < r; i++) {
                x.beginPath();
                x.moveTo(0, (c.height * i) / r);
                x.lineTo(c.width, (c.height * i) / r);
                x.stroke();
              }
              return c;
            }}
          />
        )
      }
      options={
        <>
          <div className="flex flex-wrap gap-2">
            {presets.map(([label, pr, pc]) => (
              <button
                key={label}
                type="button"
                aria-pressed={r === pr && k === pc}
                onClick={() => {
                  setRows(pr);
                  setCols(pc);
                }}
                className={cn(
                  "h-10 rounded-full border-2 px-4 font-bold",
                  r === pr && k === pc
                    ? "border-ink bg-ink text-white"
                    : "border-stone-200 bg-white",
                )}
              >
                <bdi dir="ltr">{label}</bdi>
              </button>
            ))}
          </div>
          <div className="grid grid-cols-2 gap-3">
            <Num
              label={s.rows}
              value={rows}
              onChange={setRows}
              min={1}
              max={10}
            />
            <Num
              label={s.cols}
              value={cols}
              onChange={setCols}
              min={1}
              max={10}
            />
          </div>
          <p className="text-sm text-stone-500">{s.hint}</p>
        </>
      }
    />
  );
}

/* ================= Blur part of an image ================= */

export function BlurImage() {
  const { t, locale } = useTool();
  const b = t.blurImage;
  const [file, setFile] = useState<File | undefined>();
  const bmp = useBitmap(file);
  const [areas, setAreas] = useState<Area[]>([]);
  const [draft, setDraft] = useState<Area | null>(null);
  const [mode, setMode] = useState<"blur" | "pixel">("blur");
  const [strength, setStrength] = useState(6);
  const start = useRef<{ x: number; y: number } | null>(null);
  const onFiles = useCallback((f: File[]) => {
    setFile(f[0]);
    setAreas([]);
  }, []);
  const rect = (a: { x: number; y: number }, p: { x: number; y: number }) => ({
    x: Math.min(a.x, p.x),
    y: Math.min(a.y, p.y),
    w: Math.abs(a.x - p.x),
    h: Math.abs(a.y - p.y),
  });
  return (
    <FileTool
      {...IMG}
      multiple={false}
      onFilesChange={onFiles}
      run={async ([f]) => {
        if (!areas.length) throw new ToolError("needBoxes");
        const src = await decode(f);
        const c = obscure(src, areas, mode, strength);
        src.close();
        return [await result(c, f, mode === "blur" ? "blurred" : "pixelated")];
      }}
      preview={
        bmp && (
          <div className="space-y-3">
            <Stage
              cursor="crosshair"
              deps={[bmp, areas, mode, strength]}
              draw={() => obscure(scaled(bmp, PREVIEW), areas, mode, strength)}
              onPoint={{
                down: (p) => {
                  start.current = p;
                  setDraft({ ...p, w: 0, h: 0 });
                },
                move: (p) => start.current && setDraft(rect(start.current, p)),
                up: (p) => {
                  if (!start.current) return;
                  const a = rect(start.current, p);
                  start.current = null;
                  setDraft(null);
                  if (a.w > 0.01 && a.h > 0.01) setAreas((l) => [...l, a]);
                },
              }}
              overlay={[...areas, ...(draft ? [draft] : [])].map((a, i) => (
                <span
                  key={i}
                  className="pointer-events-none absolute outline-2 outline-coral outline-dashed"
                  style={{
                    left: `${a.x * 100}%`,
                    top: `${a.y * 100}%`,
                    width: `${a.w * 100}%`,
                    height: `${a.h * 100}%`,
                  }}
                />
              ))}
            />
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                className="inline-flex h-10 items-center gap-2 rounded-full border-2 border-stone-200 bg-white px-4 font-bold disabled:opacity-40"
                disabled={!areas.length}
                onClick={() => setAreas((l) => l.slice(0, -1))}
              >
                <Undo2 className="size-4" aria-hidden="true" /> {b.undo}
              </button>
              <button
                type="button"
                className="inline-flex h-10 items-center gap-2 rounded-full border-2 border-stone-200 bg-white px-4 font-bold disabled:opacity-40"
                disabled={!areas.length}
                onClick={() => setAreas([])}
              >
                <Trash2 className="size-4" aria-hidden="true" /> {b.clear}
              </button>
              <span className="text-sm text-stone-500">
                {fill(b.count, { n: formatNumber(locale, areas.length) })}
              </span>
            </div>
          </div>
        )
      }
      options={
        <>
          <Segmented
            label={b.mode}
            value={mode}
            onChange={setMode}
            options={[
              { value: "blur", label: b.blur },
              { value: "pixel", label: b.pixel },
            ]}
          />
          <RangeField
            label={b.strength}
            value={strength}
            onChange={setStrength}
            min={1}
            max={10}
          />
          <p className="text-sm text-stone-500">{b.hint}</p>
        </>
      }
    />
  );
}

/* ================= Text on an image ================= */

export function TextOnImage() {
  const { t, locale } = useTool();
  const s = t.textOnImage;
  const [file, onFilesChange] = useFirstFile();
  const bmp = useBitmap(file);
  const [o, setO] = useState<TextOpts>({
    text: locale === "ar" ? "اكتب هنا" : "Your text",
    x: 0.5,
    y: 0.85,
    sizePct: 8,
    color: "#ffffff",
    weight: 700,
    outline: true,
    box: false,
  });
  const [fontReady, setFontReady] = useState(0);
  useEffect(() => {
    loadDisplayFont(o.weight, 40).then(() => setFontReady((n) => n + 1));
  }, [o.weight]);
  const set = <K extends keyof TextOpts>(k: K, v: TextOpts[K]) =>
    setO((p) => ({ ...p, [k]: v }));
  return (
    <FileTool
      {...IMG}
      multiple={false}
      onFilesChange={onFilesChange}
      run={async ([f]) => {
        if (!o.text.trim()) throw new ToolError("emptyText");
        await loadDisplayFont(o.weight, 40);
        const src = await decode(f);
        const c = drawText(src, o);
        src.close();
        return [await result(c, f, "text")];
      }}
      preview={
        bmp && (
          <div className="space-y-2">
            <Stage
              cursor="move"
              deps={[bmp, o, fontReady]}
              draw={() => drawText(bmp, o, PREVIEW)}
              onPoint={{
                down: (p) => setO((v) => ({ ...v, x: p.x, y: p.y })),
                move: (p) => setO((v) => ({ ...v, x: p.x, y: p.y })),
              }}
            />
            <p className="text-sm text-stone-500">{s.dragHint}</p>
          </div>
        )
      }
      options={
        <>
          <TextArea
            label={s.text}
            rows={3}
            dir="auto"
            value={o.text}
            onChange={(e) => set("text", e.target.value)}
          />
          <RangeField
            label={s.size}
            value={o.sizePct}
            onChange={(v) => set("sizePct", v)}
            min={2}
            max={25}
            unit="%"
          />
          <ColorField
            label={s.color}
            value={o.color}
            onChange={(v) => set("color", v)}
          />
          <Segmented
            label={s.weight}
            value={String(o.weight) as "400" | "700" | "900"}
            onChange={(v) => set("weight", +v as 400 | 700 | 900)}
            options={[
              { value: "400", label: s.regular },
              { value: "700", label: s.bold },
              { value: "900", label: s.black },
            ]}
          />
          <Toggle
            label={s.outline}
            checked={o.outline}
            onChange={(v) => set("outline", v)}
          />
          <Toggle
            label={s.box}
            checked={o.box}
            onChange={(v) => set("box", v)}
          />
        </>
      }
    />
  );
}

/* ================= Sharpen ================= */

export function SharpenImage() {
  const { t } = useTool();
  const s = t.sharpenImage;
  const [file, onFilesChange] = useFirstFile();
  const bmp = useBitmap(file);
  const [amount, setAmount] = useState(60);
  const [compare, setCompare] = useState(false);
  return (
    <FileTool
      {...IMG}
      multiple={false}
      onFilesChange={onFilesChange}
      run={async ([f]) => {
        const src = await decode(f);
        if (src.width * src.height > 40e6) throw new ToolError("tooLarge");
        const c = sharpen(src, amount);
        src.close();
        return [await result(c, f, "sharp")];
      }}
      preview={
        bmp && (
          <div className="space-y-2">
            <Stage
              deps={[bmp, amount, compare]}
              draw={() => sharpen(bmp, compare ? 0 : amount, PREVIEW)}
            />
            <Toggle
              label={s.original}
              checked={compare}
              onChange={setCompare}
            />
          </div>
        )
      }
      options={
        <>
          <RangeField
            label={s.amount}
            value={amount}
            onChange={setAmount}
            min={0}
            max={200}
            unit="%"
          />
          <p className="text-sm text-stone-500">{s.hint}</p>
        </>
      }
    />
  );
}

/* ================= Profile photo ================= */

export function ProfilePhoto() {
  const { t } = useTool();
  const p = t.profilePhoto;
  const [file, onFilesChange] = useFirstFile();
  const bmp = useBitmap(file);
  const [o, setO] = useState<AvatarOpts>({
    size: 800,
    shape: "circle",
    zoom: 1,
    ox: 0,
    oy: 0,
    bg: null,
  });
  const [bgOn, setBgOn] = useState(false);
  const [bg, setBg] = useState("#ffffff");
  const drag = useRef<{ x: number; y: number; ox: number; oy: number } | null>(
    null,
  );
  const opts = { ...o, bg: bgOn ? bg : null };
  return (
    <FileTool
      {...IMG}
      multiple={false}
      onFilesChange={onFilesChange}
      run={async ([f]) => {
        const src = await decode(f);
        const c = avatar(src, opts);
        src.close();
        const png = !opts.bg && opts.shape === "circle";
        return [
          await result(c, f, "profile", png ? "image/png" : "image/jpeg", 0.92),
        ];
      }}
      preview={
        bmp && (
          <div className="space-y-2">
            <Stage
              checker
              cursor="move"
              deps={[bmp, o, bgOn, bg]}
              draw={() => avatar(bmp, { ...opts, size: 480 })}
              onPoint={{
                down: (pt) => (drag.current = { ...pt, ox: o.ox, oy: o.oy }),
                move: (pt) => {
                  const d = drag.current;
                  if (!d) return;
                  const k = 2 / o.zoom;
                  setO((v) => ({
                    ...v,
                    ox: Math.max(-1, Math.min(1, d.ox - (pt.x - d.x) * k * 2)),
                    oy: Math.max(-1, Math.min(1, d.oy - (pt.y - d.y) * k * 2)),
                  }));
                },
                up: () => (drag.current = null),
              }}
            />
            <p className="text-sm text-stone-500">{p.dragHint}</p>
          </div>
        )
      }
      options={
        <>
          <Segmented
            label={p.shape}
            value={o.shape}
            onChange={(v) => setO((s) => ({ ...s, shape: v }))}
            options={[
              { value: "circle", label: p.circle },
              { value: "square", label: p.square },
            ]}
          />
          <RangeField
            label={p.zoom}
            value={Math.round(o.zoom * 100)}
            onChange={(v) => setO((s) => ({ ...s, zoom: v / 100 }))}
            min={100}
            max={400}
            unit="%"
          />
          <Choice
            label={p.size}
            value={String(o.size)}
            onChange={(v) => setO((s) => ({ ...s, size: +v }))}
            options={["400", "800", "1080"].map((v) => ({
              value: v,
              label: `${v} px`,
            }))}
          />
          <Toggle label={p.background} checked={bgOn} onChange={setBgOn} />
          {bgOn && <ColorField label={p.bgColor} value={bg} onChange={setBg} />}
          <p className="text-sm text-stone-500">{p.hint}</p>
        </>
      }
    />
  );
}

/* ================= GIF maker ================= */

export function GifMaker() {
  const { t, locale } = useTool();
  const g = t.gifMaker;
  const [width, setWidth] = useState<number | "">(480);
  const [delay, setDelay] = useState(500);
  const [loop, setLoop] = useState(true);
  const [fit, setFit] = useState<"contain" | "cover">("contain");
  return (
    <FileTool
      {...IMG}
      multiple
      orderable
      min={2}
      run={async (files) => {
        if (width === "") throw new ToolError("needSize");
        const r = await makeGif(files, { width, delayMs: delay, loop, fit });
        return [
          {
            blob: r.blob,
            name: r.name,
            note: `${formatNumber(locale, r.w)}×${formatNumber(locale, r.h)} · ${fill(g.frames, { n: formatNumber(locale, files.length) })}`,
          },
        ];
      }}
      options={
        <>
          <Num
            label={g.width}
            value={width}
            onChange={setWidth}
            min={64}
            max={1200}
            step={20}
            unit="px"
          />
          <RangeField
            label={g.delay}
            value={delay}
            onChange={setDelay}
            min={50}
            max={3000}
            step={50}
            unit="ms"
          />
          <Segmented
            label={g.fit}
            value={fit}
            onChange={setFit}
            options={[
              { value: "contain", label: g.contain },
              { value: "cover", label: g.cover },
            ]}
          />
          <Toggle label={g.loop} checked={loop} onChange={setLoop} />
          <p className="text-sm text-stone-500">{g.hint}</p>
        </>
      }
    />
  );
}

/* ================= Chart maker ================= */

const PALETTE = [
  "#ff5a36",
  "#0d9488",
  "#6366f1",
  "#f59e0b",
  "#ec4899",
  "#0ea5e9",
  "#84cc16",
  "#a855f7",
];

type Row = { label: string; value: number };

function parseRows(text: string): Row[] {
  const toLatin = (s: string) =>
    s
      .replace(/[٠-٩]/g, (d) => String("٠١٢٣٤٥٦٧٨٩".indexOf(d)))
      .replace(/[٫]/g, ".")
      .replace(/[٬,](?=\d{3}\b)/g, "");
  const rows: Row[] = [];
  for (const line of text.split("\n")) {
    const m = toLatin(line).match(/^(.*?)[\s,،:;\t]+(-?\d+(?:\.\d+)?)\s*$/);
    if (m && m[1].trim()) rows.push({ label: m[1].trim(), value: +m[2] });
  }
  return rows;
}

function drawChart(
  rows: Row[],
  o: {
    type: "bar" | "line" | "pie";
    title: string;
    rtl: boolean;
    color: string;
    locale: "ar" | "en";
  },
  W = 1600,
  H = 1000,
) {
  const c = document.createElement("canvas");
  c.width = W;
  c.height = H;
  const x = c.getContext("2d")!;
  const font = (w: number, px: number) =>
    `${w} ${px}px system-ui, Tahoma, sans-serif`;
  const num = (v: number) => formatNumber(o.locale, v);
  x.fillStyle = "#fff";
  x.fillRect(0, 0, W, H);
  x.fillStyle = "#1c1917";
  x.textAlign = "center";
  x.textBaseline = "middle";
  x.direction = o.rtl ? "rtl" : "ltr";
  let top = 60;
  if (o.title.trim()) {
    x.font = font(700, 54);
    x.fillText(o.title, W / 2, 70);
    top = 150;
  }
  const list = o.rtl && o.type !== "pie" ? [...rows].reverse() : rows;
  if (!list.length) return c;
  if (o.type === "pie") {
    const total = list.reduce((a, r) => a + Math.max(0, r.value), 0) || 1;
    const R = Math.min(W * 0.28, (H - top - 60) / 2);
    const cx = o.rtl ? W * 0.66 : W * 0.34;
    const cy = top + (H - top - 40) / 2;
    let a0 = -Math.PI / 2;
    list.forEach((r, i) => {
      const a1 = a0 + (Math.max(0, r.value) / total) * Math.PI * 2;
      x.beginPath();
      x.moveTo(cx, cy);
      x.arc(cx, cy, R, a0, a1);
      x.closePath();
      x.fillStyle = PALETTE[i % PALETTE.length];
      x.fill();
      x.strokeStyle = "#fff";
      x.lineWidth = 4;
      x.stroke();
      a0 = a1;
    });
    // legend
    x.font = font(500, 34);
    x.textAlign = o.rtl ? "right" : "left";
    const lx = o.rtl ? W * 0.36 : W * 0.64;
    list.forEach((r, i) => {
      const y = cy - (list.length - 1) * 30 + i * 60;
      x.fillStyle = PALETTE[i % PALETTE.length];
      x.fillRect(o.rtl ? lx + 10 : lx - 46, y - 16, 32, 32);
      x.fillStyle = "#1c1917";
      x.fillText(
        `${r.label} · ${num(Math.round((Math.max(0, r.value) / total) * 1000) / 10)}%`,
        lx,
        y,
      );
    });
    return c;
  }
  // round axis ends to a "nice" step (1, 2 or 5 times a power of ten)
  const rawMax = Math.max(0, ...list.map((r) => r.value));
  const rawMin = Math.min(0, ...list.map((r) => r.value));
  const rough = (rawMax - rawMin || 1) / 5;
  const pow = 10 ** Math.floor(Math.log10(rough));
  const tick = [1, 2, 5, 10].map((m) => m * pow).find((v) => v >= rough)!;
  const max = Math.ceil(rawMax / tick) * tick;
  const min = Math.floor(rawMin / tick) * tick;
  const span = max - min || 1;
  const ticks = Math.round(span / tick);
  const L = o.rtl ? 60 : 140;
  const Rm = o.rtl ? 140 : 60;
  const B = 120;
  const pw = W - L - Rm;
  const ph = H - top - B;
  const yOf = (v: number) => top + ph - ((v - min) / span) * ph;
  // grid and axis labels
  x.font = font(400, 28);
  x.textAlign = o.rtl ? "left" : "right";
  for (let i = 0; i <= ticks; i++) {
    const v = min + tick * i;
    const y = yOf(v);
    x.strokeStyle = "#e7e5e4";
    x.lineWidth = 2;
    x.beginPath();
    x.moveTo(L, y);
    x.lineTo(W - Rm, y);
    x.stroke();
    x.fillStyle = "#78716c";
    x.fillText(num(Math.round(v * 100) / 100), o.rtl ? W - Rm + 16 : L - 16, y);
  }
  const step = pw / list.length;
  x.textAlign = "center";
  list.forEach((r, i) => {
    const cxp = L + step * (i + 0.5);
    x.fillStyle = "#44403c";
    x.font = font(500, Math.min(30, step * 0.3));
    x.fillText(r.label, cxp, top + ph + 40, step * 0.95);
  });
  if (o.type === "bar") {
    list.forEach((r, i) => {
      const bw = step * 0.62;
      const y0 = yOf(0);
      const y1 = yOf(r.value);
      x.fillStyle = o.color;
      x.beginPath();
      x.roundRect(
        L + step * i + (step - bw) / 2,
        Math.min(y0, y1),
        bw,
        Math.abs(y1 - y0),
        10,
      );
      x.fill();
      x.fillStyle = "#1c1917";
      x.font = font(700, Math.min(30, step * 0.28));
      x.fillText(num(r.value), L + step * (i + 0.5), Math.min(y0, y1) - 22);
    });
  } else {
    x.strokeStyle = o.color;
    x.lineWidth = 8;
    x.lineJoin = "round";
    x.beginPath();
    list.forEach((r, i) => {
      const px = L + step * (i + 0.5);
      if (i) x.lineTo(px, yOf(r.value));
      else x.moveTo(px, yOf(r.value));
    });
    x.stroke();
    list.forEach((r, i) => {
      const px = L + step * (i + 0.5);
      x.fillStyle = o.color;
      x.beginPath();
      x.arc(px, yOf(r.value), 12, 0, Math.PI * 2);
      x.fill();
      x.fillStyle = "#1c1917";
      x.font = font(700, 28);
      x.fillText(num(r.value), px, yOf(r.value) - 36);
    });
  }
  return c;
}

export function ChartMaker() {
  const { t, locale } = useTool();
  const s = t.chartMaker;
  const toast = useToast();
  const [data, setData] = useState(s.sample);
  const [type, setType] = useState<"bar" | "line" | "pie">("bar");
  const [title, setTitle] = useState(s.sampleTitle);
  const [color, setColor] = useState("#ff5a36");
  const [rtl, setRtl] = useState(locale === "ar");
  const rows = useMemo(() => parseRows(data), [data]);
  const opts = { type, title, rtl, color, locale };
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const id = requestAnimationFrame(() => {
      const src = drawChart(rows, { type, title, rtl, color, locale });
      const el = ref.current;
      if (!el) return;
      el.width = src.width;
      el.height = src.height;
      el.getContext("2d")!.drawImage(src, 0, 0);
    });
    return () => cancelAnimationFrame(id);
  }, [rows, type, title, rtl, color, locale]);
  return (
    <div className="mt-8 grid grid-cols-1 items-start gap-5 lg:grid-cols-[minmax(0,1fr)_320px]">
      <div className="min-w-0 space-y-4">
        <Panel>
          <canvas ref={ref} className="block h-auto w-full rounded-lg" />
          {!rows.length && <p className="text-sm text-stone-500">{s.empty}</p>}
        </Panel>
        <TextArea
          label={s.data}
          dir="auto"
          rows={8}
          value={data}
          onChange={(e) => setData(e.target.value)}
        />
        <p className="text-sm text-stone-500">{s.dataHint}</p>
      </div>
      <aside className="space-y-4 rounded-3xl border border-stone-200 bg-white p-5 lg:sticky lg:top-20">
        <p className="font-display text-lg font-bold">{t.common.options}</p>
        <Segmented
          label={s.type}
          value={type}
          onChange={setType}
          options={[
            { value: "bar", label: s.bar },
            { value: "line", label: s.line },
            { value: "pie", label: s.pie },
          ]}
        />
        <TextField
          label={s.title}
          dir="auto"
          value={title}
          onChange={(e) => setTitle(e.target.value)}
        />
        {type !== "pie" && (
          <ColorField label={s.color} value={color} onChange={setColor} />
        )}
        <Toggle label={s.rtl} checked={rtl} onChange={setRtl} />
        <button
          type="button"
          className={cn(btn(true), "h-14 w-full rounded-2xl text-lg")}
          disabled={!rows.length}
          onClick={async () => {
            const c = drawChart(rows, opts);
            const blob = await toBlob(c, "image/png");
            saveFile(blob, `chart-${type}.png`);
            toast({
              kind: "success",
              title: t.common.downloadStarted,
              message: `chart-${type}.png`,
            });
          }}
        >
          <Download className="size-5" aria-hidden="true" /> {s.download}
        </button>
      </aside>
    </div>
  );
}
