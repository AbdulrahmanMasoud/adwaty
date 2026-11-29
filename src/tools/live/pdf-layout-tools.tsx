"use client";

import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
  type PointerEvent as RPointerEvent,
} from "react";
import { ChevronLeft, ChevronRight, Trash2, Undo2 } from "lucide-react";
import { Choice, Segmented } from "@/components/ui/choice";
import { TextArea, TextField, Toggle } from "@/components/ui/fields";
import { AlertBox } from "@/components/ui/toast";
import { FileTool } from "@/components/tools/file-tool";
import { useTool } from "@/components/tools/tool-context";
import { fill, formatNumber, intlLocale } from "@/i18n/format";
import { cn } from "@/lib/cn";
import { ToolError } from "@/tools/engine/errors";
import { baseName, isPdf } from "@/tools/engine/files";
import {
  bookletPdf,
  compressPdfToSize,
  filterPdf,
  nUpPdf,
  redactPdf,
  resizePdf,
  splitPdfBySize,
  splitScanPages,
  type Paper,
  type RedactBox,
} from "@/tools/engine/pdf-layout";
import {
  fillForm,
  readFields,
  type FormField,
  type FormValues,
} from "@/tools/engine/pdf-form";
import { pdfText, zipFiles } from "@/tools/engine/pdf-read";
import { renderPage } from "@/tools/engine/pdf-render";
import { usePdfDoc } from "./pdf-pages";
import { iconBtn, Num, Panel } from "./shared";

const PDF = {
  kind: "pdf" as const,
  accept: isPdf,
  acceptAttr: "application/pdf,.pdf",
  multiple: false,
};

function usePages() {
  const { t, locale } = useTool();
  return (n: number) => fill(t.common.pages, { n: formatNumber(locale, n) });
}

function PaperChoice({
  value,
  onChange,
  withSmall = true,
}: {
  value: Paper;
  onChange: (p: Paper) => void;
  withSmall?: boolean;
}) {
  const { t } = useTool();
  const papers: Paper[] = withSmall
    ? ["a4", "a3", "a5", "letter", "legal"]
    : ["a4", "a3", "letter"];
  return (
    <Choice
      label={t.pdf.paper}
      value={value}
      onChange={onChange}
      options={papers.map((p) => ({ value: p, label: t.pdf.papers[p] }))}
    />
  );
}

/** Size presets in KB, then a free number. */
function KbPicker({
  label,
  value,
  onChange,
  presets,
}: {
  label: string;
  value: number | "";
  onChange: (v: number | "") => void;
  presets: number[];
}) {
  return (
    <>
      <div className="flex flex-wrap gap-2">
        {presets.map((v) => (
          <button
            key={v}
            type="button"
            aria-pressed={value === v}
            onClick={() => onChange(v)}
            className={cn(
              "h-10 rounded-full border-2 px-4 font-bold",
              value === v
                ? "border-ink bg-ink text-white"
                : "border-stone-200 bg-white",
            )}
          >
            <bdi dir="ltr">{v >= 1024 ? `${v / 1024} MB` : `${v} KB`}</bdi>
          </button>
        ))}
      </div>
      <Num
        label={label}
        value={value}
        onChange={onChange}
        min={20}
        max={200000}
        step={50}
        unit="KB"
      />
    </>
  );
}

/* ================= Compress PDF to a size ================= */

export function CompressPdfSize() {
  const { t } = useTool();
  const c = t.compressPdfSize;
  const pages = usePages();
  const [kb, setKb] = useState<number | "">(500);
  const [gray, setGray] = useState(false);
  return (
    <FileTool
      {...PDF}
      run={async ([f]) => {
        if (kb === "" || kb < 20) throw new ToolError("needSize");
        const r = await compressPdfToSize(f, kb, { gray });
        return [{ ...r, note: r.kept ? undefined : pages(r.pages) }];
      }}
      options={
        <>
          <KbPicker
            label={c.target}
            value={kb}
            onChange={setKb}
            presets={[200, 500, 1024, 2048, 5120]}
          />
          <Toggle label={c.gray} checked={gray} onChange={setGray} />
          <p className="text-sm text-stone-500">{c.hint}</p>
        </>
      }
    />
  );
}

/* ================= Split PDF by size ================= */

export function SplitPdfSize() {
  const { t, locale } = useTool();
  const s = t.splitPdfSize;
  const [kb, setKb] = useState<number | "">(5120);
  const n = (v: number) => formatNumber(locale, v);
  return (
    <FileTool
      {...PDF}
      run={async ([f]) => {
        if (kb === "" || kb < 20) throw new ToolError("needSize");
        const parts = await splitPdfBySize(f, kb);
        const list = parts.map((p) => ({
          blob: p.blob,
          name: p.name,
          note:
            (p.from === p.to
              ? fill(s.page, { n: n(p.from) })
              : fill(s.pagesRange, { a: n(p.from), b: n(p.to) })) +
            (p.over ? ` · ${s.over}` : ""),
        }));
        if (list.length < 2) return list;
        const zip = await zipFiles(list, `${baseName(f.name)}-parts.zip`);
        return [{ ...zip, note: fill(s.all, { n: n(list.length) }) }, ...list];
      }}
      options={
        <>
          <KbPicker
            label={s.max}
            value={kb}
            onChange={setKb}
            presets={[1024, 2048, 5120, 10240, 25600]}
          />
          <p className="text-sm text-stone-500">{s.hint}</p>
        </>
      }
    />
  );
}

/* ================= Grayscale / black & white ================= */

const DPI_OPTS = (t: {
  pdf: { dpi: { low: string; mid: string; high: string } };
}) => [
  { value: "100" as const, label: t.pdf.dpi.low },
  { value: "150" as const, label: t.pdf.dpi.mid },
  { value: "220" as const, label: t.pdf.dpi.high },
];

export function PdfGrayscale() {
  const { t } = useTool();
  const g = t.pdfGrayscale;
  const pages = usePages();
  const [mode, setMode] = useState<"gray" | "bw">("gray");
  const [dpi, setDpi] = useState<"100" | "150" | "220">("150");
  return (
    <FileTool
      {...PDF}
      run={async ([f]) => {
        const r = await filterPdf(f, mode, +dpi);
        return [{ ...r, before: undefined, note: pages(r.pages) }];
      }}
      options={
        <>
          <Segmented
            label={g.mode}
            value={mode}
            onChange={setMode}
            options={[
              { value: "gray", label: g.gray },
              { value: "bw", label: g.bw },
            ]}
          />
          <Segmented
            label={t.pdf.quality}
            value={dpi}
            onChange={setDpi}
            options={DPI_OPTS(t)}
          />
          <p className="text-sm text-stone-500">{g.hint}</p>
        </>
      }
    />
  );
}

/* ================= Invert colors ================= */

export function InvertPdf() {
  const { t } = useTool();
  const pages = usePages();
  const [dpi, setDpi] = useState<"100" | "150" | "220">("150");
  return (
    <FileTool
      {...PDF}
      run={async ([f]) => {
        const r = await filterPdf(f, "invert", +dpi);
        return [{ ...r, before: undefined, note: pages(r.pages) }];
      }}
      options={
        <>
          <Segmented
            label={t.pdf.quality}
            value={dpi}
            onChange={setDpi}
            options={DPI_OPTS(t)}
          />
          <p className="text-sm text-stone-500">{t.invertPdf.hint}</p>
        </>
      }
    />
  );
}

/* ================= Resize pages ================= */

export function ResizePdf() {
  const { t } = useTool();
  const r = t.resizePdf;
  const pages = usePages();
  const [paper, setPaper] = useState<Paper>("a4");
  const [orient, setOrient] = useState<"auto" | "portrait" | "landscape">(
    "auto",
  );
  const [margin, setMargin] = useState<number | "">(0);
  return (
    <FileTool
      {...PDF}
      run={async ([f]) => {
        const res = await resizePdf(f, {
          paper,
          orient,
          marginMm: margin === "" ? 0 : margin,
        });
        return [{ ...res, before: undefined, note: pages(res.pages) }];
      }}
      options={
        <>
          <PaperChoice value={paper} onChange={setPaper} />
          <Segmented
            label={r.orient}
            value={orient}
            onChange={setOrient}
            options={[
              { value: "auto", label: r.auto },
              { value: "portrait", label: r.portrait },
              { value: "landscape", label: r.landscape },
            ]}
          />
          <Num
            label={r.margin}
            value={margin}
            onChange={setMargin}
            min={0}
            max={40}
            unit="mm"
          />
          <p className="text-sm text-stone-500">{r.hint}</p>
        </>
      }
    />
  );
}

/* ================= N-up ================= */

export function NUpPdf() {
  const { t, locale } = useTool();
  const u = t.nUpPdf;
  const [per, setPer] = useState<"2" | "4" | "6" | "9">("2");
  const [paper, setPaper] = useState<Paper>("a4");
  const [rtl, setRtl] = useState(locale === "ar");
  const [border, setBorder] = useState(true);
  return (
    <FileTool
      {...PDF}
      run={async ([f]) => {
        const res = await nUpPdf(f, {
          perSheet: +per as 2 | 4 | 6 | 9,
          paper,
          rtl,
          border,
        });
        return [
          {
            ...res,
            before: undefined,
            note: fill(u.sheets, { n: formatNumber(locale, res.pages) }),
          },
        ];
      }}
      options={
        <>
          <Segmented
            label={u.per}
            value={per}
            onChange={setPer}
            options={(["2", "4", "6", "9"] as const).map((v) => ({
              value: v,
              label: formatNumber(locale, +v),
            }))}
          />
          <PaperChoice value={paper} onChange={setPaper} withSmall={false} />
          <Toggle label={u.rtl} checked={rtl} onChange={setRtl} />
          <Toggle label={u.border} checked={border} onChange={setBorder} />
          <p className="text-sm text-stone-500">{u.hint}</p>
        </>
      }
    />
  );
}

/* ================= Booklet ================= */

export function PdfBooklet() {
  const { t, locale } = useTool();
  const b = t.pdfBooklet;
  const [paper, setPaper] = useState<Paper>("a4");
  const [rtl, setRtl] = useState(locale === "ar");
  return (
    <FileTool
      {...PDF}
      run={async ([f]) => {
        const res = await bookletPdf(f, { paper, rtl });
        return [
          {
            ...res,
            before: undefined,
            note: fill(b.sheets, { n: formatNumber(locale, res.pages / 2) }),
          },
        ];
      }}
      options={
        <>
          <PaperChoice value={paper} onChange={setPaper} withSmall={false} />
          <Toggle label={b.rtl} checked={rtl} onChange={setRtl} />
          <ol className="list-decimal space-y-1 ps-5 text-sm text-stone-600">
            {b.steps.map((s) => (
              <li key={s}>{s}</li>
            ))}
          </ol>
        </>
      }
    />
  );
}

/* ================= Split double-page scans ================= */

export function SplitScanPages() {
  const { t, locale } = useTool();
  const s = t.splitScanPages;
  const pages = usePages();
  const [cut, setCut] = useState<"vertical" | "horizontal">("vertical");
  const [rtl, setRtl] = useState(locale === "ar");
  return (
    <FileTool
      {...PDF}
      run={async ([f]) => {
        const res = await splitScanPages(f, { cut, rtl });
        return [{ ...res, before: undefined, note: pages(res.pages) }];
      }}
      options={
        <>
          <Segmented
            label={s.cut}
            value={cut}
            onChange={setCut}
            options={[
              { value: "vertical", label: s.vertical },
              { value: "horizontal", label: s.horizontal },
            ]}
          />
          {cut === "vertical" && (
            <Toggle label={s.rtl} checked={rtl} onChange={setRtl} />
          )}
          <p className="text-sm text-stone-500">{s.hint}</p>
        </>
      }
    />
  );
}

/* ================= Redact ================= */

function RedactEditor({
  file,
  boxes,
  setBoxes,
}: {
  file: File | undefined;
  boxes: Record<number, RedactBox[]>;
  setBoxes: (b: Record<number, RedactBox[]>) => void;
}) {
  const { t, locale, rtl } = useTool();
  const r = t.redactPdf;
  const doc = usePdfDoc(file);
  const [page, setPage] = useState(0);
  const [img, setImg] = useState<string | null>(null);
  const [draft, setDraft] = useState<RedactBox | null>(null);
  const area = useRef<HTMLDivElement>(null);
  const start = useRef<{ x: number; y: number } | null>(null);

  useEffect(() => {
    let cancelled = false;
    if (!doc) return;
    doc.getPage(page + 1).then(async (p) => {
      const vp = p.getViewport({ scale: 1 });
      const c = await renderPage(doc, page, 1000 / vp.width);
      if (!cancelled) setImg(c.toDataURL("image/jpeg", 0.85));
      c.width = c.height = 0;
    });
    return () => {
      cancelled = true;
    };
  }, [doc, page]);

  if (!doc || !img) return null;
  const list = boxes[page] ?? [];
  const total = Object.values(boxes).reduce((a, l) => a + l.length, 0);
  const Prev = rtl ? ChevronRight : ChevronLeft;
  const Next = rtl ? ChevronLeft : ChevronRight;
  const at = (e: RPointerEvent) => {
    const b = area.current!.getBoundingClientRect();
    return {
      x: Math.min(1, Math.max(0, (e.clientX - b.left) / b.width)),
      y: Math.min(1, Math.max(0, (e.clientY - b.top) / b.height)),
    };
  };
  const rect = (a: { x: number; y: number }, b: { x: number; y: number }) => ({
    x: Math.min(a.x, b.x),
    y: Math.min(a.y, b.y),
    w: Math.abs(a.x - b.x),
    h: Math.abs(a.y - b.y),
  });
  const setList = (l: RedactBox[]) => setBoxes({ ...boxes, [page]: l });

  return (
    <div className="space-y-3 rounded-3xl border border-stone-200 bg-white p-4">
      <div className="flex items-center justify-between gap-2">
        <button
          type="button"
          className={iconBtn}
          aria-label={r.prevPage}
          disabled={page === 0}
          onClick={() => setPage(page - 1)}
        >
          <Prev className="size-5" aria-hidden="true" />
        </button>
        <p className="text-center font-bold">
          {fill(r.pageOf, {
            n: formatNumber(locale, page + 1),
            total: formatNumber(locale, doc.numPages),
          })}
        </p>
        <button
          type="button"
          className={iconBtn}
          aria-label={r.nextPage}
          disabled={page >= doc.numPages - 1}
          onClick={() => setPage(page + 1)}
        >
          <Next className="size-5" aria-hidden="true" />
        </button>
      </div>
      <div
        ref={area}
        dir="ltr"
        className="relative mx-auto w-full max-w-xl cursor-crosshair touch-none select-none"
        onPointerDown={(e) => {
          e.currentTarget.setPointerCapture(e.pointerId);
          start.current = at(e);
          setDraft({ ...start.current, w: 0, h: 0 });
        }}
        onPointerMove={(e) =>
          start.current && setDraft(rect(start.current, at(e)))
        }
        onPointerUp={(e) => {
          if (!start.current) return;
          const b = rect(start.current, at(e));
          start.current = null;
          setDraft(null);
          if (b.w > 0.005 && b.h > 0.005) setList([...list, b]);
        }}
      >
        {/* eslint-disable-next-line @next/next/no-img-element -- rendered page preview */}
        <img
          src={img}
          alt=""
          draggable={false}
          className="w-full rounded-lg border border-stone-200"
        />
        {[...list, ...(draft ? [draft] : [])].map((b, i) => (
          <span
            key={i}
            className={cn(
              "absolute",
              i === list.length
                ? "bg-black/60 outline-2 outline-coral outline-dashed"
                : "bg-black",
            )}
            style={{
              left: `${b.x * 100}%`,
              top: `${b.y * 100}%`,
              width: `${b.w * 100}%`,
              height: `${b.h * 100}%`,
            }}
          />
        ))}
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          className="inline-flex h-10 items-center gap-2 rounded-full border-2 border-stone-200 px-4 font-bold disabled:opacity-40"
          disabled={!list.length}
          onClick={() => setList(list.slice(0, -1))}
        >
          <Undo2 className="size-4" aria-hidden="true" /> {r.undo}
        </button>
        <button
          type="button"
          className="inline-flex h-10 items-center gap-2 rounded-full border-2 border-stone-200 px-4 font-bold disabled:opacity-40"
          disabled={!list.length}
          onClick={() => setList([])}
        >
          <Trash2 className="size-4" aria-hidden="true" /> {r.clearPage}
        </button>
        <span className="text-sm text-stone-500">
          {fill(r.count, { n: formatNumber(locale, total) })}
        </span>
      </div>
      <p className="text-sm text-stone-500">{r.drawHint}</p>
    </div>
  );
}

export function RedactPdf() {
  const { t, locale } = useTool();
  const r = t.redactPdf;
  const [file, setFile] = useState<File | undefined>();
  const [boxes, setBoxes] = useState<Record<number, RedactBox[]>>({});
  const [dpi, setDpi] = useState<"100" | "150" | "220">("150");
  const onFiles = useCallback((f: File[]) => {
    setFile(f[0]);
    setBoxes({});
  }, []);
  return (
    <FileTool
      {...PDF}
      onFilesChange={onFiles}
      run={async ([f]) => {
        const res = await redactPdf(f, boxes, +dpi);
        return [
          {
            ...res,
            before: undefined,
            note: fill(r.done, { n: formatNumber(locale, res.redacted) }),
          },
        ];
      }}
      preview={<RedactEditor file={file} boxes={boxes} setBoxes={setBoxes} />}
      options={
        <>
          <Segmented
            label={t.pdf.quality}
            value={dpi}
            onChange={setDpi}
            options={DPI_OPTS(t)}
          />
          <p className="text-sm text-stone-500">{r.hint}</p>
        </>
      }
    />
  );
}

/* ================= Fill forms ================= */

function FieldInput({
  field,
  value,
  onChange,
}: {
  field: FormField;
  value: string | boolean;
  onChange: (v: string | boolean) => void;
}) {
  const { t } = useTool();
  const label = <bdi dir="auto">{field.name}</bdi>;
  if (field.kind === "check")
    return <Toggle label={label} checked={!!value} onChange={onChange} />;
  if (field.kind === "choice" || field.kind === "radio") {
    const opts = [
      { value: "", label: t.fillPdf.none },
      ...field.options.map((o) => ({ value: o, label: o })),
    ];
    return (
      <Choice
        label={label}
        value={String(value)}
        onChange={onChange}
        options={opts}
      />
    );
  }
  return field.multiline ? (
    <TextArea
      label={label}
      dir="auto"
      rows={3}
      value={String(value)}
      maxLength={field.max}
      onChange={(e) => onChange(e.target.value)}
    />
  ) : (
    <TextField
      label={label}
      dir="auto"
      value={String(value)}
      maxLength={field.max}
      onChange={(e) => onChange(e.target.value)}
    />
  );
}

export function FillPdf() {
  const { t, locale } = useTool();
  const p = t.fillPdf;
  const [fields, setFields] = useState<FormField[] | null>(null);
  const [values, setValues] = useState<FormValues>({});
  const onFiles = useCallback((f: File[]) => {
    setFields(null);
    setValues({});
    if (!f[0]) return;
    readFields(f[0])
      .then((list) => {
        setFields(list);
        setValues(Object.fromEntries(list.map((x) => [x.name, x.value])));
      })
      .catch(() => setFields([]));
  }, []);
  const byPage = useMemo(() => {
    const m = new Map<number, FormField[]>();
    for (const f of fields ?? []) m.set(f.page, [...(m.get(f.page) ?? []), f]);
    return [...m.entries()];
  }, [fields]);
  return (
    <FileTool
      {...PDF}
      onFilesChange={onFiles}
      run={async ([f]) => {
        if (!fields?.length) throw new ToolError("noFields");
        const res = await fillForm(f, values);
        return [res];
      }}
      preview={
        fields && (
          <Panel>
            {fields.length === 0 ? (
              <AlertBox
                kind="warn"
                title={p.noFields}
                message={p.noFieldsMsg}
              />
            ) : (
              <>
                <p className="font-bold">
                  {fill(p.found, { n: formatNumber(locale, fields.length) })}
                </p>
                {byPage.map(([page, list]) => (
                  <fieldset key={page} className="space-y-3">
                    <legend className="mb-2 text-sm font-bold text-stone-500">
                      {page
                        ? fill(p.onPage, { n: formatNumber(locale, page) })
                        : p.otherPage}
                    </legend>
                    {list.map((f) => (
                      <FieldInput
                        key={f.name}
                        field={f}
                        value={values[f.name] ?? ""}
                        onChange={(v) =>
                          setValues((s) => ({ ...s, [f.name]: v }))
                        }
                      />
                    ))}
                  </fieldset>
                ))}
              </>
            )}
          </Panel>
        )
      }
      options={<p className="text-sm text-stone-500">{p.hint}</p>}
    />
  );
}

/* ================= Compare two PDFs ================= */

type DiffPart = { value: string; added?: boolean; removed?: boolean };

const noop = () => () => {};

export function ComparePdf() {
  const { t, locale } = useTool();
  const c = t.comparePdf;
  const [parts, setParts] = useState<DiffPart[] | null>(null);
  const mounted = useSyncExternalStore(
    noop,
    () => true,
    () => false,
  );
  const n = (v: number) => formatNumber(locale, v);
  const words = (pick: "added" | "removed") =>
    (parts ?? [])
      .filter((p) => p[pick])
      .reduce(
        (s, p) => s + (p.value.trim() ? p.value.trim().split(/\s+/).length : 0),
        0,
      );
  const same = parts?.every((p) => !p.added && !p.removed);
  return (
    <FileTool
      {...PDF}
      multiple
      orderable
      min={2}
      onFilesChange={() => setParts(null)}
      run={async (files) => {
        if (files.length !== 2) throw new ToolError("needTwo");
        const [a, b] = await Promise.all(files.map((f) => pdfText(f)));
        const ta = a.join("\n\n");
        const tb = b.join("\n\n");
        if (!ta.trim() && !tb.trim()) throw new ToolError("noText");
        const { diffLines, diffWords } = await import("diff");
        const big = ta.length + tb.length > 300_000;
        const res: DiffPart[] = big
          ? diffLines(ta, tb)
          : diffWords(ta, tb, {
              intlSegmenter: new Intl.Segmenter(intlLocale(locale), {
                granularity: "word",
              }),
            });
        setParts(res);
        const esc = (s: string) =>
          s.replace(
            /[&<>]/g,
            (ch) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;" })[ch]!,
          );
        const body = res
          .map((p) =>
            p.added
              ? `<ins>${esc(p.value)}</ins>`
              : p.removed
                ? `<del>${esc(p.value)}</del>`
                : esc(p.value),
          )
          .join("");
        const html = `<!doctype html><meta charset="utf-8"><title>${esc(c.reportTitle)}</title><style>body{font:16px/1.8 system-ui,Tahoma,sans-serif;white-space:pre-wrap;max-width:60rem;margin:2rem auto;padding:0 1rem}ins{background:#ccfbf1;text-decoration:none}del{background:#fee2e2;color:#991b1b}</style><h1>${esc(files[0].name)} ↔ ${esc(files[1].name)}</h1><div dir="auto">${body}</div>`;
        return [
          {
            blob: new Blob([html], { type: "text/html;charset=utf-8" }),
            name: `${baseName(files[0].name)}-compare.html`,
          },
        ];
      }}
      preview={
        mounted &&
        parts && (
          <Panel>
            {same ? (
              <AlertBox kind="success" title={c.same} />
            ) : (
              <>
                <div className="flex flex-wrap gap-2 text-sm font-bold">
                  <span className="rounded-full bg-teal-50 px-3 py-1 text-teal-700">
                    {fill(c.added, { n: n(words("added")) })}
                  </span>
                  <span className="rounded-full bg-red-50 px-3 py-1 text-red-700">
                    {fill(c.removed, { n: n(words("removed")) })}
                  </span>
                </div>
                <div
                  dir="auto"
                  className="max-h-[32rem] overflow-auto rounded-2xl bg-stone-50 p-4 leading-8 whitespace-pre-wrap"
                >
                  {parts.map((p, i) =>
                    p.added ? (
                      <ins key={i} className="bg-teal-100 no-underline">
                        {p.value}
                      </ins>
                    ) : p.removed ? (
                      <del key={i} className="bg-red-100 text-red-800">
                        {p.value}
                      </del>
                    ) : (
                      <span key={i}>{p.value}</span>
                    ),
                  )}
                </div>
              </>
            )}
          </Panel>
        )
      }
      options={<p className="text-sm text-stone-500">{c.hint}</p>}
    />
  );
}
