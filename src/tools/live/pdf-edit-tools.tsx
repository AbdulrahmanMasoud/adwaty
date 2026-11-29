"use client";

import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type PointerEvent as RPointerEvent,
} from "react";
import { ChevronLeft, ChevronRight, Eraser, ImageUp } from "lucide-react";
import { Choice, Segmented } from "@/components/ui/choice";
import {
  ColorField,
  RangeField,
  TextField,
  Toggle,
} from "@/components/ui/fields";
import { FileTool } from "@/components/tools/file-tool";
import { useTool } from "@/components/tools/tool-context";
import { fill, formatNumber, intlLocale } from "@/i18n/format";
import { cn } from "@/lib/cn";
import { ToolError } from "@/tools/engine/errors";
import { isPdf } from "@/tools/engine/files";
import {
  addPageNumbers,
  cropPdf,
  deletePages,
  flattenPdf,
  readMetadata,
  rotatePdf,
  signPdf,
  watermarkPdf,
  writeMetadata,
  type NumberFormat,
  type NumberPos,
  type PdfMeta,
} from "@/tools/engine/pdf-edit";
import { renderPage } from "@/tools/engine/pdf-render";
import { PageGrid, usePdfDoc } from "./pdf-pages";
import { iconBtn, Num } from "./shared";

const PDF = {
  kind: "pdf" as const,
  accept: isPdf,
  acceptAttr: "application/pdf,.pdf",
  multiple: false,
};
const pagesNote = (
  t: { common: { pages: string } },
  locale: "ar" | "en",
  n: number,
) => fill(t.common.pages, { n: formatNumber(locale, n) });

/** Keeps the chosen file so previews can use it. */
function useOneFile() {
  const [file, setFile] = useState<File | undefined>();
  const onFilesChange = useCallback((f: File[]) => setFile(f[0]), []);
  return [file, onFilesChange] as const;
}

/* ================= Rotate ================= */

export function RotatePdf() {
  const { t, locale } = useTool();
  const r = t.rotatePdf;
  const [file, onFilesChange] = useOneFile();
  const [angle, setAngle] = useState<"90" | "180" | "270">("90");
  const [ranges, setRanges] = useState("");
  return (
    <FileTool
      {...PDF}
      onFilesChange={onFilesChange}
      run={async ([f]) => {
        const res = await rotatePdf(f, +angle as 90 | 180 | 270, ranges);
        return [{ ...res, note: pagesNote(t, locale, res.pages) }];
      }}
      preview={
        <PageGrid
          file={file}
          ranges={ranges}
          onRanges={setRanges}
          mark="rotate"
          rotate={+angle}
        />
      }
      options={
        <>
          <Segmented
            label={r.angle}
            value={angle}
            onChange={setAngle}
            options={[
              { value: "90", label: r.right },
              { value: "180", label: "180°" },
              { value: "270", label: r.left },
            ]}
          />
          <TextField
            label={r.pages}
            dir="ltr"
            placeholder={r.allPages}
            value={ranges}
            onChange={(e) => setRanges(e.target.value)}
          />
          <p className="text-sm text-stone-500">{r.hint}</p>
        </>
      }
    />
  );
}

/* ================= Delete pages ================= */

export function DeletePages() {
  const { t, locale } = useTool();
  const d = t.deletePages;
  const [file, onFilesChange] = useOneFile();
  const [ranges, setRanges] = useState("");
  return (
    <FileTool
      {...PDF}
      onFilesChange={onFilesChange}
      run={async ([f]) => {
        if (!ranges.trim()) throw new ToolError("rangeEmpty");
        const res = await deletePages(f, ranges);
        return [{ ...res, note: pagesNote(t, locale, res.pages) }];
      }}
      preview={
        <PageGrid
          file={file}
          ranges={ranges}
          onRanges={setRanges}
          mark="delete"
        />
      }
      options={
        <>
          <TextField
            label={d.pages}
            dir="ltr"
            placeholder="2, 5-7"
            value={ranges}
            onChange={(e) => setRanges(e.target.value)}
          />
          <p className="text-sm text-stone-500">{d.hint}</p>
        </>
      }
    />
  );
}

/* ================= Page numbers ================= */

export function PageNumbers() {
  const { t, locale } = useTool();
  const p = t.pageNumbers;
  const [pos, setPos] = useState<NumberPos>("bottom-center");
  const [format, setFormat] = useState<NumberFormat>("n");
  const [arabic, setArabic] = useState(locale === "ar");
  const [start, setStart] = useState<number | "">(1);
  const [size, setSize] = useState(11);
  const [skipFirst, setSkipFirst] = useState(false);
  const sample = (n: number) =>
    arabic ? String(n).replace(/\d/g, (d) => "٠١٢٣٤٥٦٧٨٩"[+d]) : String(n);
  return (
    <FileTool
      {...PDF}
      run={async ([f]) => {
        const res = await addPageNumbers(f, {
          pos,
          format,
          arabic,
          start: start === "" ? 1 : start,
          sizePt: size,
          skipFirst,
        });
        return [{ ...res, note: pagesNote(t, locale, res.pages) }];
      }}
      options={
        <>
          <Choice
            label={p.position}
            value={pos}
            onChange={setPos}
            options={(
              [
                "bottom-center",
                "bottom-start",
                "bottom-end",
                "top-center",
                "top-start",
                "top-end",
              ] as const
            ).map((v) => ({
              value: v,
              label: p.positions[v],
            }))}
          />
          <Segmented
            label={p.digits}
            value={arabic ? "ar" : "en"}
            onChange={(v) => setArabic(v === "ar")}
            options={[
              { value: "ar", label: "١٢٣" },
              { value: "en", label: "123" },
            ]}
          />
          <Choice
            label={p.format}
            value={format}
            onChange={setFormat}
            options={[
              { value: "n", label: sample(3) },
              { value: "dash", label: `- ${sample(3)} -` },
              {
                value: "n-of",
                label: arabic ? `${sample(3)} من ${sample(10)}` : "3 / 10",
              },
            ]}
          />
          <Num
            label={p.start}
            value={start}
            onChange={setStart}
            min={0}
            max={9999}
          />
          <RangeField
            label={p.size}
            value={size}
            onChange={setSize}
            min={8}
            max={24}
            unit="pt"
          />
          <Toggle
            label={p.skipFirst}
            checked={skipFirst}
            onChange={setSkipFirst}
          />
        </>
      }
    />
  );
}

/* ================= Watermark ================= */

export function WatermarkPdf() {
  const { t, locale, rtl } = useTool();
  const w = t.watermarkPdf;
  const [kind, setKind] = useState<"text" | "image">("text");
  const [text, setText] = useState(locale === "ar" ? "سري" : "CONFIDENTIAL");
  const [image, setImage] = useState<File | null>(null);
  const [color, setColor] = useState("#FF5A36");
  const [opacity, setOpacity] = useState(25);
  const [size, setSize] = useState(50);
  const [angle, setAngle] = useState(45);
  const [layout, setLayout] = useState<"center" | "tile">("center");
  return (
    <FileTool
      {...PDF}
      run={async ([f]) => {
        const res = await watermarkPdf(f, {
          kind,
          text,
          image,
          color,
          opacity,
          size,
          angle,
          layout,
          rtl: /[؀-ۿ]/.test(text) || rtl,
        });
        return [{ ...res, note: pagesNote(t, locale, res.pages) }];
      }}
      options={
        <>
          <Segmented
            label=""
            value={kind}
            onChange={setKind}
            options={[
              { value: "text", label: w.text },
              { value: "image", label: w.image },
            ]}
          />
          {kind === "text" ? (
            <>
              <TextField
                label={w.textLabel}
                dir="auto"
                value={text}
                onChange={(e) => setText(e.target.value)}
              />
              <ColorField label={w.color} value={color} onChange={setColor} />
            </>
          ) : (
            <label className="flex cursor-pointer items-center gap-3 rounded-2xl border-2 border-dashed border-stone-200 p-4 hover:border-coral">
              <ImageUp className="size-5 text-coral" aria-hidden="true" />
              <span className="min-w-0 truncate text-sm font-bold">
                {image?.name ?? w.pickImage}
              </span>
              <input
                type="file"
                accept="image/png,image/jpeg,image/webp"
                className="sr-only"
                onChange={(e) => setImage(e.target.files?.[0] ?? null)}
              />
            </label>
          )}
          <Segmented
            label={w.layout}
            value={layout}
            onChange={setLayout}
            options={[
              { value: "center", label: w.center },
              { value: "tile", label: w.tile },
            ]}
          />
          <RangeField
            label={w.opacity}
            value={opacity}
            onChange={setOpacity}
            min={5}
            max={100}
            unit="%"
          />
          <RangeField
            label={w.size}
            value={size}
            onChange={setSize}
            min={10}
            max={100}
            unit="%"
          />
          <RangeField
            label={w.angle}
            value={angle}
            onChange={setAngle}
            min={-90}
            max={90}
            unit="°"
          />
        </>
      }
    />
  );
}

/* ================= Crop margins ================= */

function CropPreview({
  file,
  mm,
}: {
  file: File | undefined;
  mm: { top: number; right: number; bottom: number; left: number };
}) {
  const doc = usePdfDoc(file);
  const [img, setImg] = useState<{
    url: string;
    wmm: number;
    hmm: number;
  } | null>(null);
  useEffect(() => {
    let cancelled = false;
    if (!doc) return;
    doc.getPage(1).then(async (page) => {
      const vp = page.getViewport({ scale: 1 });
      const canvas = await renderPage(doc, 0, 600 / vp.width);
      if (!cancelled)
        setImg({
          url: canvas.toDataURL("image/jpeg", 0.85),
          wmm: (vp.width * 25.4) / 72,
          hmm: (vp.height * 25.4) / 72,
        });
    });
    return () => {
      cancelled = true;
    };
  }, [doc]);
  if (!img) return null;
  const pct = (v: number, of: number) => `${Math.min(50, (v / of) * 100)}%`;
  return (
    <div className="rounded-3xl border border-stone-200 bg-white p-4">
      <div className="relative mx-auto w-full max-w-sm" dir="ltr">
        {/* eslint-disable-next-line @next/next/no-img-element -- rendered page preview */}
        <img
          src={img.url}
          alt=""
          className="w-full rounded-lg border border-stone-200"
        />
        <div
          className="pointer-events-none absolute rounded-sm outline-[9999px] outline-black/45 [outline-style:solid] border-2 border-coral"
          style={{
            top: pct(mm.top, img.hmm),
            right: pct(mm.right, img.wmm),
            bottom: pct(mm.bottom, img.hmm),
            left: pct(mm.left, img.wmm),
          }}
        />
      </div>
    </div>
  );
}

export function CropPdf() {
  const { t, locale } = useTool();
  const c = t.cropPdf;
  const [file, onFilesChange] = useOneFile();
  const [same, setSame] = useState(true);
  const [m, setM] = useState({ top: 10, right: 10, bottom: 10, left: 10 });
  const [ranges, setRanges] = useState("");
  const set = (k: keyof typeof m) => (v: number | "") => {
    const n = v === "" ? 0 : v;
    setM((s) =>
      same ? { top: n, right: n, bottom: n, left: n } : { ...s, [k]: n },
    );
  };
  return (
    <FileTool
      {...PDF}
      onFilesChange={onFilesChange}
      run={async ([f]) => {
        const res = await cropPdf(f, m, ranges);
        return [{ ...res, note: pagesNote(t, locale, res.pages) }];
      }}
      preview={<CropPreview file={file} mm={m} />}
      options={
        <>
          <Toggle label={c.same} checked={same} onChange={setSame} />
          {same ? (
            <Num
              label={c.all}
              value={m.top}
              onChange={set("top")}
              max={200}
              unit="mm"
            />
          ) : (
            <div className="grid grid-cols-2 gap-3">
              {(["top", "bottom", "right", "left"] as const).map((k) => (
                <Num
                  key={k}
                  label={c.sides[k]}
                  value={m[k]}
                  onChange={set(k)}
                  max={200}
                  unit="mm"
                />
              ))}
            </div>
          )}
          <TextField
            label={c.pages}
            dir="ltr"
            placeholder={c.allPages}
            value={ranges}
            onChange={(e) => setRanges(e.target.value)}
          />
        </>
      }
    />
  );
}

/* ================= Flatten ================= */

export function FlattenPdf() {
  const { t, locale } = useTool();
  const f = t.flattenPdf;
  const [mode, setMode] = useState<"forms" | "image">("forms");
  const [dpi, setDpi] = useState<"110" | "150" | "200">("150");
  return (
    <FileTool
      {...PDF}
      run={async ([file]) => {
        const res = await flattenPdf(file, mode, +dpi);
        return [{ ...res, note: pagesNote(t, locale, res.pages) }];
      }}
      options={
        <>
          <Choice
            label={f.mode}
            value={mode}
            onChange={setMode}
            options={[
              { value: "forms", label: f.forms },
              { value: "image", label: f.image },
            ]}
          />
          <p className="text-sm text-stone-500">
            {mode === "forms" ? f.formsNote : f.imageNote}
          </p>
          {mode === "image" && (
            <Segmented
              label={f.quality}
              value={dpi}
              onChange={setDpi}
              options={[
                { value: "110", label: f.small },
                { value: "150", label: f.normal },
                { value: "200", label: f.high },
              ]}
            />
          )}
        </>
      }
    />
  );
}

/* ================= Metadata ================= */

const EMPTY_META: PdfMeta = {
  title: "",
  author: "",
  subject: "",
  keywords: "",
  creator: "",
  producer: "",
};

export function PdfMetadata() {
  const { t, locale } = useTool();
  const m = t.pdfMetadata;
  const [meta, setMeta] = useState<PdfMeta>(EMPTY_META);
  const [dates, setDates] = useState<{
    created?: Date;
    modified?: Date;
  } | null>(null);
  const [clear, setClear] = useState(false);
  const onFilesChange = useCallback(async (files: File[]) => {
    if (!files[0]) {
      setMeta(EMPTY_META);
      setDates(null);
      return;
    }
    try {
      const r = await readMetadata(files[0]);
      setMeta({
        title: r.title,
        author: r.author,
        subject: r.subject,
        keywords: r.keywords,
        creator: r.creator,
        producer: r.producer,
      });
      setDates({ created: r.created, modified: r.modified });
    } catch {
      setDates(null);
    }
  }, []);
  const fmt = (d?: Date) =>
    d
      ? new Intl.DateTimeFormat(intlLocale(locale), {
          dateStyle: "medium",
          timeStyle: "short",
        }).format(d)
      : "—";
  return (
    <FileTool
      {...PDF}
      onFilesChange={onFilesChange}
      run={async ([f]) => {
        const res = await writeMetadata(f, meta, clear);
        return [{ ...res, note: pagesNote(t, locale, res.pages) }];
      }}
      options={
        <>
          {(
            [
              "title",
              "author",
              "subject",
              "keywords",
              "creator",
              "producer",
            ] as const
          ).map((k) => (
            <TextField
              key={k}
              label={m.fields[k]}
              dir="auto"
              disabled={clear}
              value={meta[k]}
              onChange={(e) => setMeta((s) => ({ ...s, [k]: e.target.value }))}
            />
          ))}
          <Toggle label={m.clear} checked={clear} onChange={setClear} />
          {dates && (
            <p className="text-xs text-stone-500">
              {m.created}: {fmt(dates.created)}
              <br />
              {m.modified}: {fmt(dates.modified)}
            </p>
          )}
        </>
      }
    />
  );
}

/* ================= Sign ================= */

/** Draw with mouse, finger or pen. Exports a tightly trimmed transparent PNG. */
function SignaturePad({
  color,
  onChange,
}: {
  color: string;
  onChange: (b: Blob | null) => void;
}) {
  const { t } = useTool();
  const canvas = useRef<HTMLCanvasElement>(null);
  const last = useRef<{ x: number; y: number } | null>(null);
  const dirty = useRef(false);

  const ctx = () => {
    const c = canvas.current!;
    const x = c.getContext("2d")!;
    x.lineCap = x.lineJoin = "round";
    x.strokeStyle = color;
    return x;
  };
  const pos = (e: RPointerEvent<HTMLCanvasElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    return {
      x: ((e.clientX - r.left) / r.width) * e.currentTarget.width,
      y: ((e.clientY - r.top) / r.height) * e.currentTarget.height,
    };
  };
  const exportTrimmed = () => {
    const c = canvas.current!;
    const { data, width, height } = c
      .getContext("2d")!
      .getImageData(0, 0, c.width, c.height);
    let [x0, y0, x1, y1] = [width, height, 0, 0];
    for (let y = 0; y < height; y++)
      for (let x = 0; x < width; x++)
        if (data[(y * width + x) * 4 + 3] > 8) {
          if (x < x0) x0 = x;
          if (x > x1) x1 = x;
          if (y < y0) y0 = y;
          if (y > y1) y1 = y;
        }
    if (x1 <= x0) return onChange(null);
    const pad = 8;
    const out = document.createElement("canvas");
    out.width = x1 - x0 + pad * 2;
    out.height = y1 - y0 + pad * 2;
    out
      .getContext("2d")!
      .drawImage(
        c,
        x0 - pad,
        y0 - pad,
        out.width,
        out.height,
        0,
        0,
        out.width,
        out.height,
      );
    out.toBlob((b) => onChange(b), "image/png");
  };

  return (
    <div>
      <canvas
        ref={canvas}
        width={900}
        height={300}
        aria-label={t.signPdf.drawHere}
        className="w-full touch-none rounded-2xl border-2 border-dashed border-stone-300 bg-white"
        onPointerDown={(e) => {
          e.currentTarget.setPointerCapture(e.pointerId);
          last.current = pos(e);
          const x = ctx();
          x.lineWidth = 5;
          x.beginPath();
          x.arc(last.current.x, last.current.y, 2.5, 0, Math.PI * 2);
          x.fillStyle = color;
          x.fill();
          dirty.current = true;
        }}
        onPointerMove={(e) => {
          if (!last.current) return;
          const p = pos(e);
          const x = ctx();
          // thinner when moving fast, like ink
          const speed = Math.hypot(p.x - last.current.x, p.y - last.current.y);
          x.lineWidth =
            Math.max(2.5, 7 - speed / 8) *
            (e.pressure > 0 && e.pointerType === "pen" ? e.pressure * 1.6 : 1);
          x.beginPath();
          x.moveTo(last.current.x, last.current.y);
          x.lineTo(p.x, p.y);
          x.stroke();
          last.current = p;
        }}
        onPointerUp={() => {
          last.current = null;
          if (dirty.current) exportTrimmed();
        }}
      />
      <button
        type="button"
        className="mt-2 inline-flex items-center gap-1 text-sm font-bold text-stone-500 hover:text-ink"
        onClick={() => {
          const c = canvas.current!;
          c.getContext("2d")!.clearRect(0, 0, c.width, c.height);
          dirty.current = false;
          onChange(null);
        }}
      >
        <Eraser className="size-4" aria-hidden="true" /> {t.signPdf.clear}
      </button>
    </div>
  );
}

async function typedSignature(name: string, color: string) {
  const family =
    getComputedStyle(document.body).getPropertyValue("--font-display-face") ||
    "serif";
  const px = 120;
  const font = `italic 700 ${px}px ${family}, "Segoe Script", cursive`;
  await document.fonts.load(font).catch(() => {});
  const c = document.createElement("canvas");
  const x = c.getContext("2d")!;
  x.font = font;
  const w = Math.ceil(x.measureText(name).width) + 40;
  c.width = w;
  c.height = px * 1.6;
  x.font = font;
  x.fillStyle = color;
  x.direction = /[؀-ۿ]/.test(name) ? "rtl" : "ltr";
  x.textAlign = "center";
  x.textBaseline = "middle";
  x.fillText(name, w / 2, c.height / 2);
  return new Promise<Blob | null>((r) => c.toBlob(r, "image/png"));
}

/** Any image → PNG blob (pdf-lib embeds the signature as PNG). */
async function toPng(file: File | undefined) {
  if (!file) return null;
  try {
    const bmp = await createImageBitmap(file);
    const c = document.createElement("canvas");
    c.width = bmp.width;
    c.height = bmp.height;
    c.getContext("2d")!.drawImage(bmp, 0, 0);
    bmp.close();
    return await new Promise<Blob | null>((r) => c.toBlob(r, "image/png"));
  } catch {
    return null;
  }
}

type Box = { x: number; y: number; w: number };

function SignPlacer({
  file,
  signature,
  page,
  setPage,
  box,
  setBox,
}: {
  file: File | undefined;
  signature: Blob | null;
  page: number;
  setPage: (n: number) => void;
  box: Box;
  setBox: (b: Box) => void;
}) {
  const { t, locale, rtl } = useTool();
  const s = t.signPdf;
  const doc = usePdfDoc(file);
  const [img, setImg] = useState<string | null>(null);
  const [sigUrl, setSigUrl] = useState<string | null>(null);
  const [ratio, setRatio] = useState(0.35); // signature height / width
  const area = useRef<HTMLDivElement>(null);
  const drag = useRef<{ dx: number; dy: number } | null>(null);

  useEffect(() => {
    let cancelled = false;
    if (!doc) return;
    doc.getPage(page + 1).then(async (p) => {
      const vp = p.getViewport({ scale: 1 });
      const c = await renderPage(doc, page, 900 / vp.width);
      if (!cancelled) setImg(c.toDataURL("image/jpeg", 0.85));
    });
    return () => {
      cancelled = true;
    };
  }, [doc, page]);

  useEffect(() => {
    if (!signature) return;
    const url = URL.createObjectURL(signature);
    // eslint-disable-next-line react-hooks/set-state-in-effect -- object URL tied to this blob
    setSigUrl(url);
    createImageBitmap(signature).then((b) => {
      setRatio(b.height / b.width);
      b.close();
    });
    return () => URL.revokeObjectURL(url);
  }, [signature]);

  if (!doc || !img) return null;
  const Prev = rtl ? ChevronRight : ChevronLeft;
  const Next = rtl ? ChevronLeft : ChevronRight;

  const move = (e: RPointerEvent) => {
    const r = area.current!.getBoundingClientRect();
    if (!drag.current) return;
    const x = (e.clientX - r.left) / r.width - drag.current.dx;
    const y = (e.clientY - r.top) / r.height - drag.current.dy;
    const hFrac = (box.w * r.width * ratio) / r.height;
    setBox({
      ...box,
      x: Math.min(1 - box.w, Math.max(0, x)),
      y: Math.min(1 - hFrac, Math.max(0, y)),
    });
  };

  return (
    <div className="space-y-3 rounded-3xl border border-stone-200 bg-white p-4">
      <div className="flex items-center justify-between gap-2">
        <button
          type="button"
          className={iconBtn}
          aria-label={s.prevPage}
          disabled={page === 0}
          onClick={() => setPage(page - 1)}
        >
          <Prev className="size-5" aria-hidden="true" />
        </button>
        <p className="font-bold">
          {fill(s.pageOf, {
            n: formatNumber(locale, page + 1),
            total: formatNumber(locale, doc.numPages),
          })}
        </p>
        <button
          type="button"
          className={iconBtn}
          aria-label={s.nextPage}
          disabled={page >= doc.numPages - 1}
          onClick={() => setPage(page + 1)}
        >
          <Next className="size-5" aria-hidden="true" />
        </button>
      </div>
      <div
        ref={area}
        dir="ltr"
        className="relative mx-auto w-full max-w-xl touch-none select-none"
        onPointerMove={move}
        onPointerUp={() => (drag.current = null)}
      >
        {/* eslint-disable-next-line @next/next/no-img-element -- rendered page preview */}
        <img
          src={img}
          alt=""
          draggable={false}
          className="w-full rounded-lg border border-stone-200"
        />
        {signature && sigUrl ? (
          // eslint-disable-next-line @next/next/no-img-element -- local signature preview
          <img
            src={sigUrl}
            alt={s.yourSignature}
            draggable={false}
            className="absolute cursor-move rounded outline-2 outline-coral outline-dashed"
            style={{
              left: `${box.x * 100}%`,
              top: `${box.y * 100}%`,
              width: `${box.w * 100}%`,
            }}
            onPointerDown={(e) => {
              e.currentTarget.parentElement!.setPointerCapture(e.pointerId);
              const r = area.current!.getBoundingClientRect();
              drag.current = {
                dx: (e.clientX - r.left) / r.width - box.x,
                dy: (e.clientY - r.top) / r.height - box.y,
              };
            }}
          />
        ) : (
          <p className="absolute inset-x-0 bottom-4 mx-auto w-fit rounded-full bg-ink/80 px-4 py-2 text-sm font-bold text-white">
            {s.makeFirst}
          </p>
        )}
      </div>
      {signature && (
        <>
          <RangeField
            label={s.size}
            value={Math.round(box.w * 100)}
            onChange={(v) =>
              setBox({ ...box, w: v / 100, x: Math.min(box.x, 1 - v / 100) })
            }
            min={8}
            max={70}
            unit="%"
          />
          <p className="text-sm text-stone-500">{s.dragHint}</p>
        </>
      )}
    </div>
  );
}

export function SignPdf() {
  const { t, locale } = useTool();
  const s = t.signPdf;
  const [file, onFilesChange] = useOneFile();
  const [mode, setMode] = useState<"draw" | "type" | "image">("draw");
  const [color, setColor] = useState("#1e3a8a");
  const [drawn, setDrawn] = useState<Blob | null>(null);
  const [name, setName] = useState("");
  const [typed, setTyped] = useState<Blob | null>(null);
  const [uploaded, setUploaded] = useState<Blob | null>(null);
  const [page, setPage] = useState(0);
  const [box, setBox] = useState<Box>({ x: 0.58, y: 0.8, w: 0.3 });
  const [allPages, setAllPages] = useState(false);

  useEffect(() => {
    let cancelled = false;
    if (!name.trim()) return;
    const id = setTimeout(
      () =>
        typedSignature(name.trim(), color).then(
          (b) => !cancelled && setTyped(b),
        ),
      150,
    );
    return () => {
      cancelled = true;
      clearTimeout(id);
    };
  }, [name, color]);

  const signature =
    mode === "draw"
      ? drawn
      : mode === "type"
        ? name.trim()
          ? typed
          : null
        : uploaded;
  const onFiles = useCallback(
    (f: File[]) => {
      onFilesChange(f);
      setPage(0);
    },
    [onFilesChange],
  );

  return (
    <FileTool
      {...PDF}
      onFilesChange={onFiles}
      run={async ([f]) => {
        if (!signature) throw new ToolError("needSignature");
        // for "every page", sign the same spot on each page
        const { PDFDocument } = await import("pdf-lib");
        const total = allPages
          ? (
              await PDFDocument.load(await f.arrayBuffer(), {
                updateMetadata: false,
              })
            ).getPageCount()
          : 0;
        const placements = allPages
          ? Array.from({ length: total }, (_, i) => ({ page: i, box }))
          : [{ page, box }];
        const res = await signPdf(f, signature, placements);
        return [{ ...res, note: pagesNote(t, locale, res.pages) }];
      }}
      preview={
        <SignPlacer
          file={file}
          signature={signature}
          page={page}
          setPage={setPage}
          box={box}
          setBox={setBox}
        />
      }
      options={
        <>
          <Segmented
            label=""
            value={mode}
            onChange={setMode}
            options={[
              { value: "draw", label: s.draw },
              { value: "type", label: s.type },
              { value: "image", label: s.upload },
            ]}
          />
          {mode === "draw" && (
            <SignaturePad color={color} onChange={setDrawn} />
          )}
          {mode === "type" && (
            <TextField
              label={s.name}
              dir="auto"
              value={name}
              onChange={(e) => setName(e.target.value)}
            />
          )}
          {mode === "image" && (
            <label className="flex cursor-pointer items-center gap-3 rounded-2xl border-2 border-dashed border-stone-200 p-4 hover:border-coral">
              <ImageUp className="size-5 text-coral" aria-hidden="true" />
              <span className="text-sm font-bold">
                {uploaded ? s.imageReady : s.pickImage}
              </span>
              <input
                type="file"
                accept="image/png,image/jpeg,image/webp"
                className="sr-only"
                onChange={(e) => toPng(e.target.files?.[0]).then(setUploaded)}
              />
            </label>
          )}
          {mode !== "image" && (
            <ColorField label={s.color} value={color} onChange={setColor} />
          )}
          <Toggle
            label={s.allPages}
            checked={allPages}
            onChange={setAllPages}
          />
          <p className={cn("text-xs text-stone-500")}>{s.legal}</p>
        </>
      }
    />
  );
}
