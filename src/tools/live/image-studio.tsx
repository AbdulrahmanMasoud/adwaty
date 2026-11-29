"use client";

import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type PointerEvent,
  type ReactNode,
} from "react";
import {
  Copy,
  FlipHorizontal2,
  FlipVertical2,
  ImageUp,
  MapPin,
  Pipette,
  RotateCcw,
  RotateCw,
} from "lucide-react";
import { Choice, Segmented } from "@/components/ui/choice";
import {
  ColorField,
  RangeField,
  TextArea,
  Toggle,
} from "@/components/ui/fields";
import { FileTool } from "@/components/tools/file-tool";
import { useTool } from "@/components/tools/tool-context";
import { fill, formatNumber, intlLocale } from "@/i18n/format";
import { cn } from "@/lib/cn";
import { ToolError } from "@/tools/engine/errors";
import { baseName, isImage, MIME_EXT } from "@/tools/engine/files";
import {
  adjustFile,
  applyAdjust,
  buildIco,
  canvas,
  compressToSize,
  decode,
  displayFont,
  drawFrame,
  drawScaled,
  hex,
  NEUTRAL,
  palette,
  readPhotoInfo,
  removeMetadata,
  result,
  rotateFlip,
  squareIcon,
  toBlob,
  type Adjust,
  type Frame,
  type PhotoInfo,
} from "@/tools/engine/image-edit";
import { iconBtn, Num, Panel, useCopy } from "./shared";

const IMG = { kind: "image" as const, accept: isImage, acceptAttr: "image/*" };

/* ---------- shared preview plumbing ---------- */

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

function useFiles() {
  const [files, setFiles] = useState<File[]>([]);
  const onFilesChange = useCallback((f: File[]) => setFiles(f), []);
  return [files, onFilesChange] as const;
}

/** Shows whatever `draw` renders, redrawn on the next frame when inputs change. */
function LivePreview({
  draw,
  deps,
  checker = false,
}: {
  draw: () => HTMLCanvasElement | null;
  deps: unknown[];
  checker?: boolean;
}) {
  const ref = useRef<HTMLCanvasElement>(null);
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
  return (
    <div
      className={cn(
        "rounded-3xl border border-stone-200 p-4",
        checker
          ? "bg-[conic-gradient(#f5f5f4_25%,#fff_0_50%,#f5f5f4_0_75%,#fff_0)] bg-[length:20px_20px]"
          : "bg-white",
      )}
    >
      <canvas
        ref={ref}
        className="mx-auto block max-h-[70vh] w-auto max-w-full rounded-lg"
      />
    </div>
  );
}

const PREVIEW = 900; // px, longest side of live previews

/* ================= Compress to a set size ================= */

export function CompressToSize() {
  const { t, locale } = useTool();
  const c = t.compressToSize;
  const [kb, setKb] = useState<number | "">(100);
  const [format, setFormat] = useState<"image/jpeg" | "image/webp">(
    "image/jpeg",
  );
  return (
    <FileTool
      {...IMG}
      multiple
      run={async (files) => {
        if (kb === "" || kb < 5) throw new ToolError("needSize");
        const out = [];
        for (const f of files) {
          const r = await compressToSize(f, kb, format);
          out.push({
            ...r,
            note: `${formatNumber(locale, r.w)}×${formatNumber(locale, r.h)}${r.scaled ? ` · ${c.resized}` : ""}`,
          });
        }
        return out;
      }}
      options={
        <>
          <div className="flex flex-wrap gap-2">
            {[50, 100, 200, 500, 1000].map((v) => (
              <button
                key={v}
                type="button"
                aria-pressed={kb === v}
                onClick={() => setKb(v)}
                className={cn(
                  "h-10 rounded-full border-2 px-4 font-bold",
                  kb === v
                    ? "border-ink bg-ink text-white"
                    : "border-stone-200 bg-white",
                )}
              >
                <bdi dir="ltr">{v >= 1000 ? "1 MB" : `${v} KB`}</bdi>
              </button>
            ))}
          </div>
          <Num
            label={c.target}
            value={kb}
            onChange={setKb}
            min={5}
            max={20000}
            step={10}
            unit="KB"
          />
          <Segmented
            label={c.format}
            value={format}
            onChange={setFormat}
            options={[
              { value: "image/jpeg", label: "JPG" },
              { value: "image/webp", label: "WebP" },
            ]}
          />
          <p className="text-sm text-stone-500">{c.hint}</p>
        </>
      }
    />
  );
}

/* ================= Rotate & flip ================= */

export function RotateImage() {
  const { t } = useTool();
  const r = t.rotateImage;
  const [files, onFilesChange] = useFiles();
  const [deg, setDeg] = useState<0 | 90 | 180 | 270>(90);
  const [flipH, setFlipH] = useState(false);
  const [flipV, setFlipV] = useState(false);
  const url = useMemo(
    () => (files[0] ? URL.createObjectURL(files[0]) : null),
    [files],
  );
  useEffect(() => () => void (url && URL.revokeObjectURL(url)), [url]);
  const turn = (d: number) =>
    setDeg(((((deg + d) % 360) + 360) % 360) as 0 | 90 | 180 | 270);
  return (
    <FileTool
      {...IMG}
      multiple
      onFilesChange={onFilesChange}
      run={(files) =>
        Promise.all(files.map((f) => rotateFlip(f, deg, flipH, flipV)))
      }
      preview={
        url && (
          <div className="grid h-80 place-items-center overflow-hidden rounded-3xl border border-stone-200 bg-white p-4">
            {/* eslint-disable-next-line @next/next/no-img-element -- local preview */}
            <img
              src={url}
              alt=""
              className="max-h-60 max-w-60 transition-transform duration-300"
              style={{
                transform: `rotate(${deg}deg) scale(${flipH ? -1 : 1}, ${flipV ? -1 : 1})`,
              }}
            />
          </div>
        )
      }
      options={
        <>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              className={iconBtn}
              aria-label={r.left}
              onClick={() => turn(-90)}
            >
              <RotateCcw className="size-5" aria-hidden="true" />
            </button>
            <button
              type="button"
              className={iconBtn}
              aria-label={r.right}
              onClick={() => turn(90)}
            >
              <RotateCw className="size-5" aria-hidden="true" />
            </button>
            <button
              type="button"
              aria-pressed={flipH}
              className={cn(iconBtn, flipH && "border-ink bg-ink text-white")}
              aria-label={r.flipH}
              onClick={() => setFlipH(!flipH)}
            >
              <FlipHorizontal2 className="size-5" aria-hidden="true" />
            </button>
            <button
              type="button"
              aria-pressed={flipV}
              className={cn(iconBtn, flipV && "border-ink bg-ink text-white")}
              aria-label={r.flipV}
              onClick={() => setFlipV(!flipV)}
            >
              <FlipVertical2 className="size-5" aria-hidden="true" />
            </button>
          </div>
          <p className="text-sm text-stone-500">
            {fill(r.state, { d: `${deg}°` })}
          </p>
        </>
      }
    />
  );
}

/* ================= Photo editor ================= */

const PRESETS: Record<string, Partial<Adjust>> = {
  none: {},
  vivid: { contrast: 15, saturation: 35, brightness: 5 },
  warm: { warmth: 35, saturation: 10 },
  cool: { warmth: -35, contrast: 5 },
  vintage: { sepia: 45, contrast: -10, vignette: 45, saturation: -15 },
  bw: { grayscale: 100, contrast: 20 },
  fade: { contrast: -25, brightness: 10, saturation: -20 },
  drama: { contrast: 35, saturation: -10, vignette: 60 },
};

export function PhotoEditor() {
  const { t } = useTool();
  const p = t.photoEditor;
  const [files, onFilesChange] = useFiles();
  const bmp = useBitmap(files[0]);
  const [a, setA] = useState<Adjust>(NEUTRAL);
  const [preset, setPreset] = useState("none");
  const set = (k: keyof Adjust) => (v: number) =>
    setA((s) => ({ ...s, [k]: v }));
  return (
    <FileTool
      {...IMG}
      multiple
      onFilesChange={onFilesChange}
      run={(files) => Promise.all(files.map((f) => adjustFile(f, a)))}
      preview={
        bmp && (
          <LivePreview
            deps={[bmp, a]}
            draw={() => {
              const c = drawScaled(bmp, PREVIEW);
              applyAdjust(c, a);
              return c;
            }}
          />
        )
      }
      options={
        <>
          <div className="flex flex-wrap gap-2">
            {Object.keys(PRESETS).map((k) => (
              <button
                key={k}
                type="button"
                aria-pressed={preset === k}
                onClick={() => {
                  setPreset(k);
                  setA({ ...NEUTRAL, ...PRESETS[k] });
                }}
                className={cn(
                  "h-9 rounded-full border-2 px-3 text-sm font-bold",
                  preset === k
                    ? "border-ink bg-ink text-white"
                    : "border-stone-200 bg-white",
                )}
              >
                {p.presets[k as keyof typeof p.presets]}
              </button>
            ))}
          </div>
          {(["brightness", "contrast", "saturation", "warmth"] as const).map(
            (k) => (
              <RangeField
                key={k}
                label={p.sliders[k]}
                value={a[k]}
                onChange={set(k)}
                min={-100}
                max={100}
                unit=""
              />
            ),
          )}
          {(["sepia", "vignette"] as const).map((k) => (
            <RangeField
              key={k}
              label={p.sliders[k]}
              value={a[k]}
              onChange={set(k)}
              min={0}
              max={100}
              unit=""
            />
          ))}
          <button
            type="button"
            className="text-sm font-bold text-stone-500 underline"
            onClick={() => (setA(NEUTRAL), setPreset("none"))}
          >
            {p.reset}
          </button>
        </>
      }
    />
  );
}

/* ================= Black & white ================= */

export function Grayscale() {
  const { t } = useTool();
  const g = t.grayscale;
  const [files, onFilesChange] = useFiles();
  const bmp = useBitmap(files[0]);
  const [amount, setAmount] = useState(100);
  const [contrast, setContrast] = useState(10);
  const adj = { ...NEUTRAL, grayscale: amount, contrast };
  return (
    <FileTool
      {...IMG}
      multiple
      onFilesChange={onFilesChange}
      run={(files) => Promise.all(files.map((f) => adjustFile(f, adj, "bw")))}
      preview={
        bmp && (
          <LivePreview
            deps={[bmp, amount, contrast]}
            draw={() => {
              const c = drawScaled(bmp, PREVIEW);
              applyAdjust(c, adj);
              return c;
            }}
          />
        )
      }
      options={
        <>
          <RangeField
            label={g.amount}
            value={amount}
            onChange={setAmount}
            min={0}
            max={100}
            unit="%"
          />
          <RangeField
            label={g.contrast}
            value={contrast}
            onChange={setContrast}
            min={-50}
            max={60}
            unit=""
          />
        </>
      }
    />
  );
}

/* ================= Borders & rounded corners ================= */

const FRAMES: Record<string, Frame> = {
  rounded: {
    radius: 8,
    border: 0,
    borderColor: "#ffffff",
    padding: 0,
    background: "transparent",
    shadow: false,
    circle: false,
  },
  framed: {
    radius: 0,
    border: 4,
    borderColor: "#ffffff",
    padding: 0,
    background: "transparent",
    shadow: true,
    circle: false,
  },
  card: {
    radius: 6,
    border: 0,
    borderColor: "#ffffff",
    padding: 8,
    background: "#f5f5f4",
    shadow: true,
    circle: false,
  },
  circle: {
    radius: 50,
    border: 2,
    borderColor: "#ffffff",
    padding: 0,
    background: "transparent",
    shadow: false,
    circle: true,
  },
};

export function ImageBorder() {
  const { t } = useTool();
  const b = t.imageBorder;
  const [files, onFilesChange] = useFiles();
  const bmp = useBitmap(files[0]);
  const [preset, setPreset] = useState("rounded");
  const [f, setF] = useState<Frame>(FRAMES.rounded);
  const set =
    <K extends keyof Frame>(k: K) =>
    (v: Frame[K]) =>
      setF((s) => ({ ...s, [k]: v }));
  return (
    <FileTool
      {...IMG}
      multiple
      onFilesChange={onFilesChange}
      run={(files) =>
        Promise.all(
          files.map(async (file) => {
            const src = await decode(file);
            const c = drawFrame(src, f);
            src.close();
            return result(
              c,
              file,
              "framed",
              f.background === "transparent" || f.circle
                ? "image/png"
                : undefined,
            );
          }),
        )
      }
      preview={
        bmp && (
          <LivePreview
            checker
            deps={[bmp, f]}
            draw={() => drawFrame(drawScaled(bmp, PREVIEW), f)}
          />
        )
      }
      options={
        <>
          <Segmented
            label={b.style}
            value={preset}
            onChange={(k) => {
              setPreset(k);
              setF(FRAMES[k]);
            }}
            options={Object.keys(FRAMES).map((k) => ({
              value: k,
              label: b.presets[k as keyof typeof b.presets],
            }))}
          />
          {!f.circle && (
            <RangeField
              label={b.radius}
              value={f.radius}
              onChange={set("radius")}
              min={0}
              max={50}
              unit="%"
            />
          )}
          <RangeField
            label={b.border}
            value={f.border}
            onChange={set("border")}
            min={0}
            max={15}
            unit="%"
          />
          {f.border > 0 && (
            <ColorField
              label={b.borderColor}
              value={f.borderColor}
              onChange={set("borderColor")}
            />
          )}
          <RangeField
            label={b.padding}
            value={f.padding}
            onChange={set("padding")}
            min={0}
            max={25}
            unit="%"
          />
          <Toggle
            label={b.transparent}
            checked={f.background === "transparent"}
            onChange={(v) => set("background")(v ? "transparent" : "#f5f5f4")}
          />
          {f.background !== "transparent" && (
            <ColorField
              label={b.background}
              value={f.background}
              onChange={set("background")}
            />
          )}
          <Toggle
            label={b.shadow}
            checked={f.shadow}
            onChange={set("shadow")}
          />
        </>
      }
    />
  );
}

/* ================= Remove metadata ================= */

export function RemoveExif() {
  const { t, locale } = useTool();
  const r = t.removeExif;
  const [infos, setInfos] = useState<{ name: string; info: PhotoInfo }[]>([]);
  const store = useRef(new Map<File, PhotoInfo>());
  const onFilesChange = useCallback(async (files: File[]) => {
    const list = await Promise.all(
      files.map(async (f) => {
        const info = store.current.get(f) ?? (await readPhotoInfo(f));
        store.current.set(f, info);
        return { name: f.name, info };
      }),
    );
    setInfos(list);
  }, []);
  const fmt = (d: Date) =>
    new Intl.DateTimeFormat(intlLocale(locale), {
      dateStyle: "medium",
      timeStyle: "short",
    }).format(d);
  return (
    <FileTool
      {...IMG}
      multiple
      onFilesChange={onFilesChange}
      run={async (files) => {
        const out = [];
        for (const f of files) {
          const info = store.current.get(f) ?? (await readPhotoInfo(f));
          const res = await removeMetadata(f, info);
          out.push({ ...res, note: res.lossless ? r.lossless : r.resaved });
        }
        return out;
      }}
      preview={
        infos.length > 0 && (
          <ul className="space-y-2">
            {infos.map(({ name, info }, i) => (
              <li
                key={`${name}-${i}`}
                className="rounded-2xl border border-stone-200 bg-white p-4"
              >
                <p dir="ltr" className="truncate text-start font-bold">
                  {name}
                </p>
                {!info.hasMeta ? (
                  <p className="mt-1 text-sm text-teal-700">{r.none}</p>
                ) : (
                  <ul className="mt-2 space-y-1 text-sm">
                    {info.gps && (
                      <li className="flex items-center gap-2 font-bold text-red-600">
                        <MapPin
                          className="size-4 shrink-0"
                          aria-hidden="true"
                        />
                        {r.gps}{" "}
                        <a
                          className="underline"
                          dir="ltr"
                          target="_blank"
                          rel="noopener noreferrer"
                          href={`https://www.openstreetmap.org/?mlat=${info.gps.lat}&mlon=${info.gps.lng}#map=16/${info.gps.lat}/${info.gps.lng}`}
                        >
                          {info.gps.lat.toFixed(5)}, {info.gps.lng.toFixed(5)}
                        </a>
                      </li>
                    )}
                    {info.camera && (
                      <li>
                        {r.camera}: <bdi>{info.camera}</bdi>
                      </li>
                    )}
                    {info.date && (
                      <li>
                        {r.date}: {fmt(info.date)}
                      </li>
                    )}
                    {info.software && (
                      <li>
                        {r.software}: <bdi>{info.software}</bdi>
                      </li>
                    )}
                    {!info.gps && !info.camera && !info.date && (
                      <li>{r.other}</li>
                    )}
                  </ul>
                )}
              </li>
            ))}
          </ul>
        )
      }
      options={<p className="text-sm text-stone-500">{r.hint}</p>}
    />
  );
}

/* ================= Collage ================= */

const RATIOS = {
  square: [1, 1],
  portrait: [4, 5],
  story: [9, 16],
  wide: [16, 9],
} as const;

function drawCollage(
  imgs: ImageBitmap[],
  o: {
    cols: number;
    ratio: keyof typeof RATIOS;
    gap: number;
    radius: number;
    bg: string;
    width: number;
  },
) {
  const [rw, rh] = RATIOS[o.ratio];
  const W = o.width;
  const H = Math.round((W * rh) / rw);
  const c = canvas(W, H);
  const x = c.getContext("2d")!;
  x.fillStyle = o.bg;
  x.fillRect(0, 0, W, H);
  const n = imgs.length;
  const cols = Math.min(o.cols, n);
  const rows = Math.ceil(n / cols);
  const gap = (Math.min(W, H) * o.gap) / 100;
  const ch = (H - gap * (rows + 1)) / rows;
  imgs.forEach((img, i) => {
    const row = Math.floor(i / cols);
    const inRow = row === rows - 1 ? n - row * cols : cols; // last row stretches to fill
    const col = i - row * cols;
    const cw = (W - gap * (inRow + 1)) / inRow;
    const cx = gap + col * (cw + gap);
    const cy = gap + row * (ch + gap);
    const s = Math.max(cw / img.width, ch / img.height); // cover
    const sw = cw / s;
    const sh = ch / s;
    x.save();
    const p = new Path2D();
    p.roundRect(cx, cy, cw, ch, (Math.min(cw, ch) * o.radius) / 100);
    x.clip(p);
    x.drawImage(
      img,
      (img.width - sw) / 2,
      (img.height - sh) / 2,
      sw,
      sh,
      cx,
      cy,
      cw,
      ch,
    );
    x.restore();
  });
  return c;
}

export function Collage() {
  const { t, locale } = useTool();
  const c = t.collage;
  const [files, onFilesChange] = useFiles();
  const [bmps, setBmps] = useState<ImageBitmap[]>([]);
  const [cols, setCols] = useState<"1" | "2" | "3" | "4">("2");
  const [ratio, setRatio] = useState<keyof typeof RATIOS>("square");
  const [gap, setGap] = useState(2);
  const [radius, setRadius] = useState(4);
  const [bg, setBg] = useState("#FFFFFF");

  useEffect(() => {
    let cancelled = false;
    let made: ImageBitmap[] = [];
    Promise.all(files.map((f) => decode(f).catch(() => null))).then((list) => {
      made = list.filter((b): b is ImageBitmap => !!b);
      if (cancelled) made.forEach((b) => b.close());
      else setBmps(made);
    });
    return () => {
      cancelled = true;
      made.forEach((b) => b.close());
    };
  }, [files]);

  const opts = { cols: +cols, ratio, gap, radius, bg };
  return (
    <FileTool
      {...IMG}
      multiple
      orderable
      min={2}
      onFilesChange={onFilesChange}
      run={async (files) => {
        const imgs = await Promise.all(files.map(decode));
        const out = drawCollage(imgs, { ...opts, width: 2160 });
        imgs.forEach((b) => b.close());
        const blob = await toBlob(out, "image/jpeg", 0.92);
        return [
          {
            blob,
            name: "collage.jpg",
            note: fill(c.photos, { n: formatNumber(locale, files.length) }),
          },
        ];
      }}
      preview={
        bmps.length >= 2 && (
          <LivePreview
            deps={[bmps, cols, ratio, gap, radius, bg]}
            draw={() => drawCollage(bmps, { ...opts, width: 720 })}
          />
        )
      }
      options={
        <>
          <Segmented
            label={c.cols}
            value={cols}
            onChange={setCols}
            options={(["1", "2", "3", "4"] as const).map((v) => ({
              value: v,
              label: formatNumber(locale, +v),
            }))}
          />
          <Choice
            label={c.ratio}
            value={ratio}
            onChange={setRatio}
            options={(Object.keys(RATIOS) as (keyof typeof RATIOS)[]).map(
              (k) => ({ value: k, label: c.ratios[k] }),
            )}
          />
          <RangeField
            label={c.gap}
            value={gap}
            onChange={setGap}
            min={0}
            max={8}
            unit="%"
          />
          <RangeField
            label={c.radius}
            value={radius}
            onChange={setRadius}
            min={0}
            max={30}
            unit="%"
          />
          <ColorField label={c.bg} value={bg} onChange={setBg} />
        </>
      }
    />
  );
}

/* ================= Meme ================= */

function drawMeme(
  bmp: ImageBitmap,
  top: string,
  bottom: string,
  size: number,
  maxSide: number,
) {
  const c = drawScaled(bmp, maxSide);
  const x = c.getContext("2d")!;
  const px = Math.round((c.width * size) / 100);
  const family = displayFont();
  x.font = `900 ${px}px ${family}, Impact, sans-serif`;
  x.textAlign = "center";
  x.lineJoin = "round";
  x.fillStyle = "#fff";
  x.strokeStyle = "#000";
  x.lineWidth = Math.max(2, px / 7);
  const lines = (text: string) => {
    // wrap to the image width
    const words = text.split(/\s+/).filter(Boolean);
    const out: string[] = [];
    let line = "";
    for (const w of words) {
      const next = line ? `${line} ${w}` : w;
      if (x.measureText(next).width > c.width * 0.92 && line) {
        out.push(line);
        line = w;
      } else line = next;
    }
    if (line) out.push(line);
    return out;
  };
  const write = (text: string, fromTop: boolean) => {
    const ls = lines(text);
    x.direction = /[؀-ۿ]/.test(text) ? "rtl" : "ltr";
    ls.forEach((l, i) => {
      const y = fromTop
        ? px * 1.1 * (i + 1)
        : c.height - px * 0.35 - px * 1.1 * (ls.length - 1 - i);
      x.strokeText(l, c.width / 2, y);
      x.fillText(l, c.width / 2, y);
    });
  };
  if (top.trim()) write(top.trim(), true);
  if (bottom.trim()) write(bottom.trim(), false);
  return c;
}

export function Meme() {
  const { t, locale } = useTool();
  const m = t.meme;
  const [files, onFilesChange] = useFiles();
  const bmp = useBitmap(files[0]);
  const [top, setTop] = useState(
    locale === "ar" ? "لما تخلص الشغل بدري" : "WHEN THE BUILD PASSES",
  );
  const [bottom, setBottom] = useState(
    locale === "ar" ? "وتكتشف إنه يوم إجازة" : "ON THE FIRST TRY",
  );
  const [size, setSize] = useState(9);
  return (
    <FileTool
      {...IMG}
      multiple={false}
      onFilesChange={onFilesChange}
      run={async ([f]) => {
        const src = await decode(f);
        const c = drawMeme(src, top, bottom, size, 1600);
        src.close();
        return [await result(c, f, "meme", "image/jpeg", 0.9)];
      }}
      preview={
        bmp && (
          <LivePreview
            deps={[bmp, top, bottom, size]}
            draw={() => drawMeme(bmp, top, bottom, size, PREVIEW)}
          />
        )
      }
      options={
        <>
          <TextArea
            label={m.top}
            rows={2}
            dir="auto"
            value={top}
            onChange={(e) => setTop(e.target.value)}
          />
          <TextArea
            label={m.bottom}
            rows={2}
            dir="auto"
            value={bottom}
            onChange={(e) => setBottom(e.target.value)}
          />
          <RangeField
            label={m.size}
            value={size}
            onChange={setSize}
            min={4}
            max={16}
            unit="%"
          />
        </>
      }
    />
  );
}

/* ================= Screenshot beautifier ================= */

const BACKGROUNDS = {
  sunset: ["#ff5a36", "#ffb199"],
  ocean: ["#0ea5e9", "#6366f1"],
  mint: ["#34d399", "#0ea5e9"],
  night: ["#1c1917", "#44403c"],
  candy: ["#f472b6", "#a78bfa"],
  plain: ["#f5f5f4", "#f5f5f4"],
} as const;

function drawMockup(
  bmp: ImageBitmap | HTMLCanvasElement,
  o: {
    bg: keyof typeof BACKGROUNDS;
    padding: number;
    radius: number;
    shadow: boolean;
    frame: boolean;
  },
) {
  const iw = bmp.width;
  const bar = o.frame ? Math.round(iw * 0.045) : 0;
  const ih = bmp.height + bar;
  const pad = Math.round((Math.max(iw, ih) * o.padding) / 100);
  const c = canvas(iw + pad * 2, ih + pad * 2);
  const x = c.getContext("2d")!;
  const [a, b] = BACKGROUNDS[o.bg];
  const g = x.createLinearGradient(0, 0, c.width, c.height);
  g.addColorStop(0, a);
  g.addColorStop(1, b);
  x.fillStyle = g;
  x.fillRect(0, 0, c.width, c.height);
  const r = (Math.min(iw, ih) * o.radius) / 100;
  const box = new Path2D();
  box.roundRect(pad, pad, iw, ih, r);
  if (o.shadow) {
    x.save();
    x.shadowColor = "rgba(0,0,0,.35)";
    x.shadowBlur = pad * 0.6;
    x.shadowOffsetY = pad * 0.2;
    x.fillStyle = "#fff";
    x.fill(box);
    x.restore();
  }
  x.save();
  x.clip(box);
  if (o.frame) {
    x.fillStyle = "#ece9e6";
    x.fillRect(pad, pad, iw, bar);
    ["#ff5f57", "#febc2e", "#28c840"].forEach((col, i) => {
      x.fillStyle = col;
      x.beginPath();
      x.arc(
        pad + bar * (0.7 + i * 0.6),
        pad + bar / 2,
        bar * 0.18,
        0,
        Math.PI * 2,
      );
      x.fill();
    });
  }
  x.drawImage(bmp, pad, pad + bar);
  x.restore();
  return c;
}

export function ScreenshotMockup() {
  const { t } = useTool();
  const s = t.screenshotMockup;
  const [files, onFilesChange] = useFiles();
  const bmp = useBitmap(files[0]);
  const [bg, setBg] = useState<keyof typeof BACKGROUNDS>("sunset");
  const [padding, setPadding] = useState(8);
  const [radius, setRadius] = useState(3);
  const [shadow, setShadow] = useState(true);
  const [frame, setFrame] = useState(true);
  const o = { bg, padding, radius, shadow, frame };
  return (
    <FileTool
      {...IMG}
      multiple={false}
      onFilesChange={onFilesChange}
      run={async ([f]) => {
        const src = await decode(f);
        const c = drawMockup(src, o);
        src.close();
        return [await result(c, f, "mockup", "image/png")];
      }}
      preview={
        bmp && (
          <LivePreview
            deps={[bmp, bg, padding, radius, shadow, frame]}
            draw={() => drawMockup(drawScaled(bmp, PREVIEW), o)}
          />
        )
      }
      options={
        <>
          <div>
            <p className="fld-label">{s.background}</p>
            <div className="flex flex-wrap gap-2">
              {(Object.keys(BACKGROUNDS) as (keyof typeof BACKGROUNDS)[]).map(
                (k) => (
                  <button
                    key={k}
                    type="button"
                    aria-pressed={bg === k}
                    aria-label={s.bgs[k]}
                    title={s.bgs[k]}
                    onClick={() => setBg(k)}
                    className={cn(
                      "size-10 rounded-full border-2",
                      bg === k
                        ? "border-ink ring-2 ring-ink ring-offset-2"
                        : "border-white shadow",
                    )}
                    style={{
                      background: `linear-gradient(135deg, ${BACKGROUNDS[k][0]}, ${BACKGROUNDS[k][1]})`,
                    }}
                  />
                ),
              )}
            </div>
          </div>
          <RangeField
            label={s.padding}
            value={padding}
            onChange={setPadding}
            min={0}
            max={20}
            unit="%"
          />
          <RangeField
            label={s.radius}
            value={radius}
            onChange={setRadius}
            min={0}
            max={10}
            unit="%"
          />
          <Toggle label={s.frame} checked={frame} onChange={setFrame} />
          <Toggle label={s.shadow} checked={shadow} onChange={setShadow} />
        </>
      }
    />
  );
}

/* ================= Colors from image ================= */

function Swatch({ value, sub }: { value: string; sub?: ReactNode }) {
  const { t } = useTool();
  const copy = useCopy();
  return (
    <button
      type="button"
      onClick={() => copy(value)}
      className="group flex items-center gap-3 rounded-2xl border border-stone-200 bg-white p-2 pe-3 text-start hover:border-ink"
    >
      <span
        className="size-12 shrink-0 rounded-xl border border-black/10"
        style={{ background: value }}
      />
      <span className="min-w-0 flex-1">
        <span dir="ltr" className="block font-mono font-bold">
          {value}
        </span>
        {sub && <span className="block text-xs text-stone-500">{sub}</span>}
      </span>
      <Copy
        className="size-4 text-stone-400 group-hover:text-ink"
        aria-label={t.common.copy}
      />
    </button>
  );
}

export function ColorPicker() {
  const { t, locale } = useTool();
  const p = t.colorPicker;
  const copy = useCopy();
  const [file, setFile] = useState<File | undefined>();
  const bmp = useBitmap(file);
  const [picked, setPicked] = useState<string | null>(null);
  const view = useRef<HTMLCanvasElement>(null);
  const colors = useMemo(() => (bmp ? palette(bmp, 8) : []), [bmp]);

  useEffect(() => {
    if (!bmp || !view.current) return;
    const src = drawScaled(bmp, PREVIEW);
    const el = view.current;
    el.width = src.width;
    el.height = src.height;
    el.getContext("2d")!.drawImage(src, 0, 0);
  }, [bmp]);

  const pick = (e: PointerEvent<HTMLCanvasElement>) => {
    const el = e.currentTarget;
    const r = el.getBoundingClientRect();
    const x = Math.floor(((e.clientX - r.left) / r.width) * el.width);
    const y = Math.floor(((e.clientY - r.top) / r.height) * el.height);
    const d = el.getContext("2d")!.getImageData(x, y, 1, 1).data;
    setPicked(hex([d[0], d[1], d[2]]));
  };

  return (
    <div className="mt-8 grid grid-cols-1 items-start gap-5 md:grid-cols-[minmax(0,1fr)_320px]">
      <div className="space-y-3">
        <label
          className="flex cursor-pointer items-center justify-center gap-3 rounded-[2rem] border-[3px] border-dashed border-stone-300 bg-white p-6 font-bold hover:border-coral"
          onDragOver={(e) => e.preventDefault()}
          onDrop={(e) => {
            e.preventDefault();
            const f = e.dataTransfer.files[0];
            if (f && isImage(f)) setFile(f);
          }}
        >
          <ImageUp className="size-6 text-coral" aria-hidden="true" />{" "}
          {file ? file.name : t.common.chooseOne}
          <input
            type="file"
            accept="image/*"
            className="sr-only"
            onChange={(e) => e.target.files?.[0] && setFile(e.target.files[0])}
          />
        </label>
        {bmp && (
          <Panel>
            <p className="flex items-center gap-2 text-sm font-bold text-stone-500">
              <Pipette className="size-4" aria-hidden="true" /> {p.clickHint}
            </p>
            <canvas
              ref={view}
              onPointerDown={pick}
              className="mx-auto block max-h-[60vh] w-auto max-w-full cursor-crosshair rounded-lg"
            />
          </Panel>
        )}
      </div>
      <div className="space-y-3">
        {picked && (
          <Panel>
            <p className="font-display font-black">{p.picked}</p>
            <Swatch value={picked} />
          </Panel>
        )}
        {colors.length > 0 ? (
          <Panel>
            <p className="font-display font-black">{p.palette}</p>
            <div className="flex h-10 overflow-hidden rounded-xl">
              {colors.map((c) => (
                <span
                  key={hex(c.rgb)}
                  style={{ background: hex(c.rgb), flex: c.share }}
                />
              ))}
            </div>
            <div className="grid gap-2">
              {colors.map((c) => (
                <Swatch
                  key={hex(c.rgb)}
                  value={hex(c.rgb)}
                  sub={`${formatNumber(locale, Math.round(c.share * 100))}%`}
                />
              ))}
            </div>
            <button
              type="button"
              className="text-sm font-bold underline"
              onClick={() => copy(colors.map((c) => hex(c.rgb)).join(", "))}
            >
              {p.copyAll}
            </button>
          </Panel>
        ) : (
          <div className="grid min-h-40 place-items-center rounded-3xl border-2 border-dashed border-stone-200 p-6 text-center text-stone-400">
            {p.empty}
          </div>
        )}
      </div>
    </div>
  );
}

/* ================= Favicon ================= */

const PNG_SIZES = [
  { size: 180, name: "apple-touch-icon.png" },
  { size: 192, name: "icon-192.png" },
  { size: 512, name: "icon-512.png" },
  { size: 32, name: "favicon-32x32.png" },
  { size: 16, name: "favicon-16x16.png" },
];

const FAVICON_HTML = `<link rel="icon" href="/favicon.ico" sizes="48x48">
<link rel="icon" type="image/png" sizes="32x32" href="/favicon-32x32.png">
<link rel="apple-touch-icon" href="/apple-touch-icon.png">
<link rel="manifest" href="/site.webmanifest">`;

export function Favicon() {
  const { t } = useTool();
  const f = t.favicon;
  const [files, onFilesChange] = useFiles();
  const bmp = useBitmap(files[0]);
  const [pad, setPad] = useState(8);
  const [useBg, setUseBg] = useState(false);
  const [bg, setBg] = useState("#FF5A36");
  const [radius, setRadius] = useState(22);
  const opts = { pad, bg: useBg ? bg : null, radius };

  return (
    <FileTool
      {...IMG}
      multiple={false}
      onFilesChange={onFilesChange}
      run={async ([file]) => {
        const src = await decode(file);
        const png = async (size: number) =>
          new Uint8Array(
            await (await toBlob(squareIcon(src, size, opts))).arrayBuffer(),
          );
        const ico = await buildIco(
          await Promise.all(
            [16, 32, 48].map(async (size) => ({ size, data: await png(size) })),
          ),
        );
        const pngs = await Promise.all(
          PNG_SIZES.map(async (p) => ({ ...p, data: await png(p.size) })),
        );
        src.close();
        const manifest = JSON.stringify(
          {
            name: "",
            short_name: "",
            icons: [
              { src: "/icon-192.png", sizes: "192x192", type: "image/png" },
              { src: "/icon-512.png", sizes: "512x512", type: "image/png" },
            ],
            theme_color: useBg ? bg : "#ffffff",
            background_color: "#ffffff",
            display: "standalone",
          },
          null,
          2,
        );
        const { zipSync, strToU8 } = await import("fflate");
        const zip = zipSync({
          "favicon.ico": new Uint8Array(await ico.arrayBuffer()),
          ...Object.fromEntries(pngs.map((p) => [p.name, p.data])),
          "site.webmanifest": strToU8(manifest),
          "README.txt": strToU8(`${f.readme}\n\n${FAVICON_HTML}\n`),
        });
        const base = baseName(file.name);
        return [
          {
            blob: new Blob([zip as BlobPart], { type: "application/zip" }),
            name: `${base}-favicons.zip`,
            note: f.zipNote,
          },
          { blob: ico, name: "favicon.ico" },
          ...pngs.slice(0, 3).map((p) => ({
            blob: new Blob([p.data as BlobPart], { type: "image/png" }),
            name: p.name,
          })),
        ];
      }}
      preview={
        bmp && (
          <Panel>
            <div className="flex flex-wrap items-end justify-center gap-6">
              {[16, 32, 64, 128].map((s) => (
                <figure key={s} className="text-center">
                  <LiveIcon bmp={bmp} size={s} opts={opts} />
                  <figcaption className="mt-1 text-xs text-stone-500">
                    {s}px
                  </figcaption>
                </figure>
              ))}
            </div>
            <TextArea
              aria-label={f.html}
              rows={4}
              dir="ltr"
              readOnly
              className="font-mono text-xs!"
              value={FAVICON_HTML}
            />
          </Panel>
        )
      }
      options={
        <>
          <RangeField
            label={f.padding}
            value={pad}
            onChange={setPad}
            min={0}
            max={30}
            unit="%"
          />
          <Toggle label={f.useBg} checked={useBg} onChange={setUseBg} />
          {useBg && (
            <>
              <ColorField label={f.bg} value={bg} onChange={setBg} />
              <RangeField
                label={f.radius}
                value={radius}
                onChange={setRadius}
                min={0}
                max={50}
                unit="%"
              />
            </>
          )}
          <p className="text-sm text-stone-500">{f.hint}</p>
        </>
      }
    />
  );
}

function LiveIcon({
  bmp,
  size,
  opts,
}: {
  bmp: ImageBitmap;
  size: number;
  opts: { pad: number; bg: string | null; radius: number };
}) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const src = squareIcon(bmp, size, opts);
    const el = ref.current!;
    el.width = size;
    el.height = size;
    el.getContext("2d")!.drawImage(src, 0, 0);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- opts fields listed
  }, [bmp, size, opts.pad, opts.bg, opts.radius]);
  return (
    <canvas
      ref={ref}
      style={{
        width: Math.max(size, 32),
        height: Math.max(size, 32),
        imageRendering: size < 32 ? "pixelated" : "auto",
      }}
      className="rounded border border-stone-200 bg-[conic-gradient(#f5f5f4_25%,#fff_0_50%,#f5f5f4_0_75%,#fff_0)] bg-[length:8px_8px]"
    />
  );
}

/* ================= SVG to PNG ================= */

const isSvg = (f: File) => f.type === "image/svg+xml" || /\.svg$/i.test(f.name);

/** Renders SVG text at an exact pixel size by rewriting its width/height. */
async function rasterSvg(text: string, targetW: number | null, scale: number) {
  const doc = new DOMParser().parseFromString(text, "image/svg+xml");
  const svg = doc.documentElement;
  if (svg.nodeName !== "svg" || doc.querySelector("parsererror"))
    throw new ToolError("badSvg");
  const vb = svg
    .getAttribute("viewBox")
    ?.split(/[\s,]+/)
    .map(Number);
  const num = (v: string | null) =>
    v && !v.endsWith("%") ? parseFloat(v) : NaN;
  let w = num(svg.getAttribute("width"));
  let h = num(svg.getAttribute("height"));
  if (!(w > 0 && h > 0)) {
    if (vb && vb.length === 4 && vb[2] > 0 && vb[3] > 0)
      [w, h] = [vb[2], vb[3]];
    else [w, h] = [300, 150];
  }
  if (!svg.getAttribute("viewBox"))
    svg.setAttribute("viewBox", `0 0 ${w} ${h}`);
  const outW = Math.round(targetW ?? w * scale);
  const outH = Math.round((outW * h) / w);
  svg.setAttribute("width", String(outW));
  svg.setAttribute("height", String(outH));
  const url = URL.createObjectURL(
    new Blob([new XMLSerializer().serializeToString(svg)], {
      type: "image/svg+xml",
    }),
  );
  try {
    const img = new Image();
    img.decoding = "async";
    img.src = url;
    await img.decode().catch(() => {
      throw new ToolError("badSvg");
    });
    return { img, w: outW, h: outH };
  } finally {
    URL.revokeObjectURL(url);
  }
}

export function SvgToPng() {
  const { t, locale } = useTool();
  const s = t.svgToPng;
  const [sizing, setSizing] = useState<"scale" | "width">("scale");
  const [scale, setScale] = useState<"1" | "2" | "4">("2");
  const [width, setWidth] = useState<number | "">(1024);
  const [format, setFormat] = useState<
    "image/png" | "image/jpeg" | "image/webp"
  >("image/png");
  const [bg, setBg] = useState(false);
  return (
    <FileTool
      kind="image"
      accept={isSvg}
      acceptAttr="image/svg+xml,.svg"
      multiple
      run={async (files) => {
        const out = [];
        for (const f of files) {
          const { img, w, h } = await rasterSvg(
            await f.text(),
            sizing === "width" && width ? width : null,
            +scale,
          );
          const c = canvas(w, h);
          const x = c.getContext("2d")!;
          if (bg || format === "image/jpeg") {
            x.fillStyle = "#fff";
            x.fillRect(0, 0, w, h);
          }
          x.drawImage(img, 0, 0, w, h);
          const blob = await toBlob(c, format, 0.92);
          out.push({
            blob,
            name: `${baseName(f.name)}.${MIME_EXT[format]}`,
            note: `${formatNumber(locale, w)}×${formatNumber(locale, h)}`,
          });
        }
        return out;
      }}
      options={
        <>
          <Segmented
            label={s.size}
            value={sizing}
            onChange={setSizing}
            options={[
              { value: "scale", label: s.byScale },
              { value: "width", label: s.byWidth },
            ]}
          />
          {sizing === "scale" ? (
            <Segmented
              label=""
              value={scale}
              onChange={setScale}
              options={[
                { value: "1", label: "1×" },
                { value: "2", label: "2×" },
                { value: "4", label: "4×" },
              ]}
            />
          ) : (
            <Num
              label={s.width}
              value={width}
              onChange={setWidth}
              min={16}
              max={8000}
              step={64}
              unit="px"
            />
          )}
          <Segmented
            label={s.format}
            value={format}
            onChange={setFormat}
            options={[
              { value: "image/png", label: "PNG" },
              { value: "image/jpeg", label: "JPG" },
              { value: "image/webp", label: "WebP" },
            ]}
          />
          {format !== "image/jpeg" && (
            <Toggle label={s.whiteBg} checked={bg} onChange={setBg} />
          )}
        </>
      }
    />
  );
}
