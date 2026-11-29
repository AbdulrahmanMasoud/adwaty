"use client";

import { useCallback, useEffect, useState, type DragEvent } from "react";
import {
  ArrowDownUp,
  ChevronLeft,
  ChevronRight,
  RotateCcw,
} from "lucide-react";
import { Segmented } from "@/components/ui/choice";
import { TextArea, TextField, Toggle } from "@/components/ui/fields";
import { AlertBox } from "@/components/ui/toast";
import { FileTool } from "@/components/tools/file-tool";
import { useTool } from "@/components/tools/tool-context";
import { fill, formatNumber } from "@/i18n/format";
import { cn } from "@/lib/cn";
import { ToolError } from "@/tools/engine/errors";
import { baseName, isPdf } from "@/tools/engine/files";
import {
  extractPdfImages,
  pdfText,
  pdfToImages,
  reorderPdf,
  zipFiles,
} from "@/tools/engine/pdf-read";
import { usePdfDoc, useThumbs } from "./pdf-pages";
import { CopyButton, Panel } from "./shared";

const PDF = {
  kind: "pdf" as const,
  accept: isPdf,
  acceptAttr: "application/pdf,.pdf",
  multiple: false,
};

/* ================= PDF to text ================= */

export function PdfToText() {
  const { t, locale } = useTool();
  const p = t.pdfToText;
  const [pages, setPages] = useState<string[] | null>(null);
  const [markers, setMarkers] = useState(true);
  const text = pages
    ? pages
        .map((s, i) =>
          markers ? `— ${fill(p.page, { n: i + 1 })} —\n${s}` : s,
        )
        .join("\n\n")
    : "";
  const empty = pages !== null && pages.every((s) => !s.trim());
  return (
    <FileTool
      {...PDF}
      onFilesChange={() => setPages(null)}
      run={async ([f]) => {
        const res = await pdfText(f);
        setPages(res);
        const body = res
          .map((s, i) => `— ${fill(p.page, { n: i + 1 })} —\n${s}`)
          .join("\n\n");
        return [
          {
            blob: new Blob(["﻿", body], { type: "text/plain;charset=utf-8" }),
            name: `${baseName(f.name)}.txt`,
            note: fill(t.common.pages, { n: formatNumber(locale, res.length) }),
          },
        ];
      }}
      preview={
        pages && (
          <Panel>
            {empty ? (
              <AlertBox kind="warn" title={p.noText} message={p.noTextMsg} />
            ) : (
              <>
                <Toggle
                  label={p.markers}
                  checked={markers}
                  onChange={setMarkers}
                />
                <TextArea
                  aria-label={p.result}
                  rows={14}
                  dir="auto"
                  readOnly
                  value={text}
                />
                <CopyButton text={text} />
              </>
            )}
          </Panel>
        )
      }
      options={<p className="text-sm text-stone-500">{p.hint}</p>}
    />
  );
}

/* ================= PDF to images ================= */

export function PdfToImages() {
  const { t, locale } = useTool();
  const p = t.pdfToImages;
  const [dpi, setDpi] = useState<"72" | "150" | "300">("150");
  const [format, setFormat] = useState<"image/jpeg" | "image/png">(
    "image/jpeg",
  );
  const [ranges, setRanges] = useState("");
  return (
    <FileTool
      {...PDF}
      run={async ([f]) => {
        const imgs = await pdfToImages(f, { dpi: +dpi, format, ranges });
        const list = imgs.map((i) => ({
          blob: i.blob,
          name: i.name,
          note: fill(p.pageN, { n: formatNumber(locale, i.page) }),
        }));
        if (imgs.length < 2) return list;
        const zip = await zipFiles(imgs, `${baseName(f.name)}-images.zip`);
        return [
          {
            ...zip,
            note: fill(p.all, { n: formatNumber(locale, imgs.length) }),
          },
          ...list,
        ];
      }}
      options={
        <>
          <Segmented
            label={p.quality}
            value={dpi}
            onChange={setDpi}
            options={[
              { value: "72", label: p.screen },
              { value: "150", label: p.normal },
              { value: "300", label: p.print },
            ]}
          />
          <Segmented
            label={p.format}
            value={format}
            onChange={setFormat}
            options={[
              { value: "image/jpeg", label: "JPG" },
              { value: "image/png", label: "PNG" },
            ]}
          />
          <TextField
            label={p.pages}
            dir="ltr"
            placeholder={p.allPages}
            value={ranges}
            onChange={(e) => setRanges(e.target.value)}
          />
        </>
      }
    />
  );
}

/* ================= Reorder pages ================= */

function ReorderGrid({
  file,
  order,
  setOrder,
}: {
  file: File | undefined;
  order: number[];
  setOrder: (o: number[]) => void;
}) {
  const { t, locale, rtl } = useTool();
  const r = t.reorderPdf;
  const doc = usePdfDoc(file);
  const thumbs = useThumbs(doc, 140);
  const [dragFrom, setDragFrom] = useState<number | null>(null);
  const [over, setOver] = useState<number | null>(null);
  if (!doc || !order.length) return null;
  const move = (from: number, to: number) => {
    if (to < 0 || to >= order.length || from === to) return;
    const next = [...order];
    const [x] = next.splice(from, 1);
    next.splice(to, 0, x);
    setOrder(next);
  };
  const Before = rtl ? ChevronRight : ChevronLeft;
  const After = rtl ? ChevronLeft : ChevronRight;
  return (
    <div className="rounded-3xl border border-stone-200 bg-white p-4">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <p className="text-sm font-bold text-stone-500">{r.dragHint}</p>
        <div className="flex gap-2 text-sm">
          <button
            type="button"
            className="inline-flex items-center gap-1 rounded-full border border-stone-200 px-3 py-1 font-bold hover:border-ink"
            onClick={() => setOrder([...order].reverse())}
          >
            <ArrowDownUp className="size-4" aria-hidden="true" /> {r.reverse}
          </button>
          <button
            type="button"
            className="inline-flex items-center gap-1 rounded-full border border-stone-200 px-3 py-1 font-bold hover:border-ink"
            onClick={() => setOrder([...order].sort((a, b) => a - b))}
          >
            <RotateCcw className="size-4" aria-hidden="true" /> {r.reset}
          </button>
        </div>
      </div>
      <ol className="grid grid-cols-3 gap-3 sm:grid-cols-4 md:grid-cols-5">
        {order.map((page, pos) => (
          <li
            key={page}
            draggable
            onDragStart={(e: DragEvent) => {
              setDragFrom(pos);
              e.dataTransfer.effectAllowed = "move";
            }}
            onDragOver={(e) => {
              e.preventDefault();
              setOver(pos);
            }}
            onDragLeave={() => setOver(null)}
            onDrop={(e) => {
              e.preventDefault();
              if (dragFrom !== null) move(dragFrom, pos);
              setDragFrom(null);
              setOver(null);
            }}
            onDragEnd={() => (setDragFrom(null), setOver(null))}
            className={cn(
              "cursor-grab rounded-xl transition active:cursor-grabbing",
              dragFrom === pos && "opacity-40",
              over === pos &&
                dragFrom !== pos &&
                "ring-2 ring-coral ring-offset-2",
            )}
          >
            <div className="relative grid aspect-[3/4] place-items-center overflow-hidden rounded-xl border-2 border-stone-200 bg-stone-50">
              {thumbs[page] ? (
                // eslint-disable-next-line @next/next/no-img-element -- rendered page preview
                <img
                  src={thumbs[page]}
                  alt=""
                  draggable={false}
                  className="max-h-full max-w-full"
                />
              ) : (
                <span className="shimmer absolute inset-0 bg-stone-100" />
              )}
              <span className="absolute start-1.5 top-1.5 rounded-full bg-ink px-2 text-xs font-bold text-white">
                {formatNumber(locale, pos + 1)}
              </span>
            </div>
            <div className="mt-1 flex items-center justify-between text-xs text-stone-500">
              <button
                type="button"
                className="grid size-7 place-items-center rounded-full hover:bg-stone-100 disabled:invisible"
                aria-label={r.earlier}
                disabled={pos === 0}
                onClick={() => move(pos, pos - 1)}
              >
                <Before className="size-4" aria-hidden="true" />
              </button>
              <span>{fill(r.orig, { n: formatNumber(locale, page + 1) })}</span>
              <button
                type="button"
                className="grid size-7 place-items-center rounded-full hover:bg-stone-100 disabled:invisible"
                aria-label={r.later}
                disabled={pos === order.length - 1}
                onClick={() => move(pos, pos + 1)}
              >
                <After className="size-4" aria-hidden="true" />
              </button>
            </div>
          </li>
        ))}
      </ol>
    </div>
  );
}

export function ReorderPdf() {
  const { t, locale } = useTool();
  const [file, setFile] = useState<File | undefined>();
  const [order, setOrder] = useState<number[]>([]);
  const doc = usePdfDoc(file);
  const total = doc?.numPages ?? 0;
  useEffect(() => {
    // a new document starts in its original order
    // eslint-disable-next-line react-hooks/set-state-in-effect -- derived from the loaded document
    setOrder(Array.from({ length: total }, (_, i) => i));
  }, [total, file]);
  const onFilesChange = useCallback((f: File[]) => setFile(f[0]), []);
  return (
    <FileTool
      {...PDF}
      onFilesChange={onFilesChange}
      run={async ([f]) => {
        if (!order.length) throw new ToolError("rangeEmpty");
        const res = await reorderPdf(f, order);
        return [
          {
            ...res,
            note: fill(t.common.pages, { n: formatNumber(locale, res.pages) }),
          },
        ];
      }}
      preview={<ReorderGrid file={file} order={order} setOrder={setOrder} />}
      options={<p className="text-sm text-stone-500">{t.reorderPdf.hint}</p>}
    />
  );
}

/* ================= Extract images ================= */

export function PdfExtractImages() {
  const { t, locale } = useTool();
  const e = t.pdfExtractImages;
  const [small, setSmall] = useState(false);
  return (
    <FileTool
      {...PDF}
      run={async ([f]) => {
        const imgs = await extractPdfImages(f, small ? 1 : 32);
        if (!imgs.length) throw new ToolError("noImages");
        const list = imgs.map((i) => ({
          blob: i.blob,
          name: i.name,
          note: `${formatNumber(locale, i.w)}×${formatNumber(locale, i.h)}`,
        }));
        if (imgs.length < 2) return list;
        const zip = await zipFiles(imgs, `${baseName(f.name)}-images.zip`);
        return [
          {
            ...zip,
            note: fill(e.all, { n: formatNumber(locale, imgs.length) }),
          },
          ...list,
        ];
      }}
      options={
        <>
          <Toggle label={e.small} checked={small} onChange={setSmall} />
          <p className="text-sm text-stone-500">{e.hint}</p>
        </>
      }
    />
  );
}

/* ================= CSV to Excel ================= */

/** Reads a CSV that might be UTF-8 or Windows-1256 (old Arabic Excel exports). */
async function readCsvText(file: File) {
  const buf = await file.arrayBuffer();
  try {
    return new TextDecoder("utf-8", { fatal: true })
      .decode(buf)
      .replace(/^﻿/, "");
  } catch {
    return new TextDecoder("windows-1256").decode(buf);
  }
}

const isCsv = (f: File) =>
  /\.(csv|tsv|txt)$/i.test(f.name) || f.type === "text/csv";

export function CsvToExcel() {
  const { t, locale } = useTool();
  const c = t.csvToExcel;
  const [header, setHeader] = useState(true);
  const [rtl, setRtl] = useState(locale === "ar");
  const [numbers, setNumbers] = useState(true);
  const [preview, setPreview] = useState<string[][] | null>(null);
  const onFilesChange = useCallback(async (files: File[]) => {
    if (!files[0]) return setPreview(null);
    const { default: Papa } = await import("papaparse");
    const r = Papa.parse<string[]>(await readCsvText(files[0]), {
      skipEmptyLines: true,
      preview: 6,
    });
    setPreview(r.data);
  }, []);

  return (
    <FileTool
      kind="data"
      accept={isCsv}
      acceptAttr=".csv,.tsv,.txt,text/csv"
      multiple
      onFilesChange={onFilesChange}
      run={async (files) => {
        const [{ default: Papa }, { default: writeExcelFile }] =
          await Promise.all([
            import("papaparse"),
            import("write-excel-file/browser"),
          ]);
        const out = [];
        for (const f of files) {
          const rows = Papa.parse<string[]>(await readCsvText(f), {
            skipEmptyLines: true,
          }).data;
          const cols = Math.max(0, ...rows.map((r) => r.length));
          const data = rows.map((row, ri) =>
            Array.from({ length: cols }, (_, ci) => {
              const v = (row[ci] ?? "").trim();
              if (header && ri === 0)
                return { value: v, fontWeight: "bold" as const };
              // numbers become real numbers, but keep leading zeros (phone numbers, codes)
              if (
                numbers &&
                /^-?\d+(\.\d+)?$/.test(v) &&
                !/^0\d/.test(v) &&
                v.length < 16
              )
                return { value: Number(v) };
              return v ? { value: v } : null;
            }),
          );
          const widths = Array.from({ length: cols }, (_, ci) => ({
            width: Math.min(
              60,
              Math.max(
                8,
                ...rows.slice(0, 500).map((r) => (r[ci] ?? "").length + 2),
              ),
            ),
          }));
          const blob = await writeExcelFile(data, {
            columns: widths,
            rightToLeft: rtl,
            stickyRowsCount: header ? 1 : 0,
            sheet: baseName(f.name).slice(0, 31) || "Sheet1",
          }).toBlob();
          out.push({
            blob,
            name: `${baseName(f.name)}.xlsx`,
            note: fill(c.rows, { n: formatNumber(locale, rows.length) }),
          });
        }
        return out;
      }}
      preview={
        preview && (
          <div className="overflow-x-auto rounded-3xl border border-stone-200 bg-white p-4">
            <p className="mb-2 text-sm font-bold text-stone-500">{c.preview}</p>
            <table dir="auto" className="w-full text-sm">
              <tbody>
                {preview.map((row, i) => (
                  <tr
                    key={i}
                    className={cn(
                      "border-b border-stone-100",
                      i === 0 && header && "font-bold",
                    )}
                  >
                    {row.map((cell, j) => (
                      <td key={j} className="max-w-48 truncate px-2 py-1.5">
                        {cell}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )
      }
      options={
        <>
          <Toggle label={c.header} checked={header} onChange={setHeader} />
          <Toggle label={c.rtl} checked={rtl} onChange={setRtl} />
          <Toggle label={c.numbers} checked={numbers} onChange={setNumbers} />
          <p className="text-sm text-stone-500">{c.hint}</p>
        </>
      }
    />
  );
}
