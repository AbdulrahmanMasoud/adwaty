"use client";

import { useEffect, useState } from "react";
import { Check, RotateCw, X } from "lucide-react";
import type { PDFDocumentProxy } from "pdfjs-dist";
import { useTool } from "@/components/tools/tool-context";
import { formatNumber } from "@/i18n/format";
import { cn } from "@/lib/cn";
import { openPdf, renderPage } from "@/tools/engine/pdf-render";

/** Opens a PDF with pdf.js for previews; null while loading or if unreadable. */
export function usePdfDoc(file: File | undefined) {
  const [doc, setDoc] = useState<PDFDocumentProxy | null>(null);
  useEffect(() => {
    let cancelled = false;
    let opened: PDFDocumentProxy | null = null;
    if (!file) return;
    file
      .arrayBuffer()
      .then(openPdf)
      .then((d) => {
        opened = d;
        if (cancelled) d.loadingTask.destroy();
        else setDoc(d);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
      setDoc(null);
      opened?.loadingTask.destroy();
    };
  }, [file]);
  return doc;
}

/** Page images as data URLs, rendered one by one so the first ones show quickly. */
export function useThumbs(
  doc: PDFDocumentProxy | null,
  width = 160,
  limit = 300,
) {
  const [thumbs, setThumbs] = useState<string[]>([]);
  useEffect(() => {
    let cancelled = false;
    if (!doc) return;
    (async () => {
      const n = Math.min(doc.numPages, limit);
      for (let i = 0; i < n && !cancelled; i++) {
        const page = await doc.getPage(i + 1);
        const scale = width / page.getViewport({ scale: 1 }).width;
        const canvas = await renderPage(doc, i, scale * 2);
        const url = canvas.toDataURL("image/jpeg", 0.8);
        canvas.width = canvas.height = 0;
        if (!cancelled) setThumbs((t) => [...t, url]);
      }
    })();
    return () => {
      cancelled = true;
      setThumbs([]);
    };
  }, [doc, width, limit]);
  return thumbs;
}

/* ---------- ranges <-> selected pages ---------- */

const toLatin = (s: string) =>
  s.replace(/[٠-٩]/g, (d) => String("٠١٢٣٤٥٦٧٨٩".indexOf(d)));

/** "1-3, 5" → {0,1,2,4}; invalid parts are ignored. */
export function rangesToSet(ranges: string, max: number) {
  const set = new Set<number>();
  for (const part of toLatin(ranges).split(/[,،]/)) {
    const m = part.trim().match(/^(\d+)\s*(?:-\s*(\d+))?$/);
    if (!m) continue;
    let a = +m[1];
    let b = m[2] ? +m[2] : a;
    if (a > b) [a, b] = [b, a];
    for (let i = Math.max(1, a); i <= Math.min(max, b); i++) set.add(i - 1);
  }
  return set;
}

/** {0,1,2,4} → "1-3, 5" */
export function setToRanges(set: Set<number>) {
  const s = [...set].sort((a, b) => a - b);
  const out: string[] = [];
  for (let i = 0; i < s.length; i++) {
    let j = i;
    while (j + 1 < s.length && s[j + 1] === s[j] + 1) j++;
    out.push(j > i ? `${s[i] + 1}-${s[j] + 1}` : `${s[i] + 1}`);
    i = j;
  }
  return out.join(", ");
}

/** Clickable page thumbnails that select pages (synced with a ranges string). */
export function PageGrid({
  file,
  ranges,
  onRanges,
  mark,
  rotate = 0,
}: {
  file: File | undefined;
  ranges: string;
  onRanges: (r: string) => void;
  /** how a selected page looks: will be deleted, or rotated */
  mark: "delete" | "rotate" | "select";
  rotate?: number;
}) {
  const { t, locale } = useTool();
  const doc = usePdfDoc(file);
  const thumbs = useThumbs(doc);
  if (!doc) return null;
  const total = doc.numPages;
  const selected = rangesToSet(ranges, total);
  const toggle = (i: number) => {
    const next = new Set(selected);
    if (next.has(i)) next.delete(i);
    else next.add(i);
    onRanges(setToRanges(next));
  };

  return (
    <div className="rounded-3xl border border-stone-200 bg-white p-4">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <p className="text-sm font-bold text-stone-500">{t.common.tapPages}</p>
        <div className="flex gap-2 text-sm">
          <button
            type="button"
            className="rounded-full border border-stone-200 px-3 py-1 font-bold hover:border-ink"
            onClick={() => onRanges(`1-${total}`)}
          >
            {t.common.selectAll}
          </button>
          <button
            type="button"
            className="rounded-full border border-stone-200 px-3 py-1 font-bold hover:border-ink"
            onClick={() => onRanges("")}
          >
            {t.common.selectNone}
          </button>
        </div>
      </div>
      <ul className="grid grid-cols-3 gap-3 sm:grid-cols-4 md:grid-cols-5">
        {Array.from({ length: Math.min(total, 300) }, (_, i) => {
          const on = selected.has(i);
          return (
            <li key={i}>
              <button
                type="button"
                aria-pressed={on}
                aria-label={`${t.common.page} ${i + 1}`}
                onClick={() => toggle(i)}
                className={cn(
                  "relative grid aspect-[3/4] w-full place-items-center overflow-hidden rounded-xl border-2 bg-stone-50 transition",
                  on
                    ? mark === "delete"
                      ? "border-red-500"
                      : "border-coral"
                    : "border-stone-200 hover:border-stone-400",
                )}
              >
                {thumbs[i] ? (
                  // eslint-disable-next-line @next/next/no-img-element -- rendered page preview
                  <img
                    src={thumbs[i]}
                    alt=""
                    className={cn(
                      "max-h-full max-w-full transition-transform",
                      mark === "delete" && on && "opacity-30",
                    )}
                    style={
                      mark === "rotate" && on
                        ? { transform: `rotate(${rotate}deg)` }
                        : undefined
                    }
                  />
                ) : (
                  <span className="shimmer absolute inset-0 bg-stone-100" />
                )}
                {on && (
                  <span
                    className={cn(
                      "absolute end-1.5 top-1.5 grid size-6 place-items-center rounded-full text-white",
                      mark === "delete" ? "bg-red-500" : "bg-coral",
                    )}
                  >
                    {mark === "delete" ? (
                      <X className="size-4" />
                    ) : mark === "rotate" ? (
                      <RotateCw className="size-3.5" />
                    ) : (
                      <Check className="size-4" />
                    )}
                  </span>
                )}
              </button>
              <p className="mt-1 text-center text-xs text-stone-500">
                {formatNumber(locale, i + 1)}
              </p>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
