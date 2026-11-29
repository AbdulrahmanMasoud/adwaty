"use client";

import type { PDFDocumentProxy } from "pdfjs-dist";

let lib: Promise<typeof import("pdfjs-dist")> | null = null;

/** pdf.js with its worker, loaded once and only when a page needs rendering. */
export function pdfjs() {
  lib ??= import("pdfjs-dist").then((m) => {
    m.GlobalWorkerOptions.workerPort = new Worker(
      new URL("pdfjs-dist/build/pdf.worker.min.mjs", import.meta.url),
      { type: "module" },
    );
    return m;
  });
  return lib;
}

export async function openPdf(
  data: ArrayBuffer | Uint8Array,
): Promise<PDFDocumentProxy> {
  const { getDocument } = await pdfjs();
  // pdf.js takes ownership of the buffer, so give it a copy
  const bytes =
    data instanceof Uint8Array ? data.slice() : new Uint8Array(data.slice(0));
  return getDocument({ data: bytes }).promise;
}

/** Renders one page (0-based) to a canvas at `scale` (1 = 72 dpi). */
export async function renderPage(
  doc: PDFDocumentProxy,
  index: number,
  scale: number,
) {
  const page = await doc.getPage(index + 1);
  const viewport = page.getViewport({ scale });
  const canvas = document.createElement("canvas");
  canvas.width = Math.ceil(viewport.width);
  canvas.height = Math.ceil(viewport.height);
  await page.render({ canvas, viewport }).promise;
  page.cleanup();
  return canvas;
}
