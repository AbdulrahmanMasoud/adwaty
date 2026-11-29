"use client";

import { ToolError } from "./errors";
import { baseName } from "./files";
import type { ImageResult } from "./image-ops";

/** pdf-lib is ~500 KB, so it's only loaded when a PDF tool runs. */
const pdfLib = () => import("pdf-lib");

async function load(file: File) {
  const { PDFDocument } = await pdfLib();
  try {
    return await PDFDocument.load(await file.arrayBuffer());
  } catch {
    throw new ToolError("encrypted", { name: file.name });
  }
}

const asPdf = (bytes: Uint8Array) =>
  new Blob([bytes as BlobPart], { type: "application/pdf" });

export async function pageCount(file: File) {
  return (await load(file)).getPageCount();
}

export async function mergePdfs(
  files: File[],
): Promise<ImageResult & { pages: number }> {
  const { PDFDocument } = await pdfLib();
  const out = await PDFDocument.create();
  let pages = 0;
  for (const f of files) {
    const src = await load(f);
    const copied = await out.copyPages(src, src.getPageIndices());
    copied.forEach((p) => out.addPage(p));
    pages += copied.length;
  }
  return { blob: asPdf(await out.save()), name: "merged.pdf", pages };
}

/** "1-3, 5" → [[0,1,2],[4]]. Accepts Arabic-Indic digits and the Arabic comma. */
export function parseRanges(input: string, max: number): number[][] {
  const text = input.replace(/[٠-٩]/g, (d) => String("٠١٢٣٤٥٦٧٨٩".indexOf(d)));
  const groups: number[][] = [];
  for (const part of text.split(/[,،]/)) {
    const p = part.trim();
    if (!p) continue;
    const m = p.match(/^(\d+)\s*(?:-\s*(\d+))?$/);
    if (!m) throw new ToolError("rangeSyntax", { part: p });
    let a = Number(m[1]);
    let b = m[2] ? Number(m[2]) : a;
    if (a > b) [a, b] = [b, a];
    if (a < 1 || b > max) throw new ToolError("rangeBounds", { max });
    groups.push(Array.from({ length: b - a + 1 }, (_, i) => a - 1 + i));
  }
  if (!groups.length) throw new ToolError("rangeEmpty");
  return groups;
}

export async function splitPdf(
  file: File,
  ranges: string,
  mode: "one" | "each",
) {
  const { PDFDocument } = await pdfLib();
  const src = await load(file);
  const groups = parseRanges(ranges, src.getPageCount());
  const sets = mode === "each" ? groups : [groups.flat()];
  const results: (ImageResult & { pages: number })[] = [];
  for (const [i, pages] of sets.entries()) {
    const doc = await PDFDocument.create();
    (await doc.copyPages(src, pages)).forEach((p) => doc.addPage(p));
    const suffix = sets.length > 1 ? `-part${i + 1}` : "-pages";
    results.push({
      blob: asPdf(await doc.save()),
      name: `${baseName(file.name)}${suffix}.pdf`,
      pages: pages.length,
    });
  }
  return results;
}

/** One page per image, in order. Images are re-encoded as JPEG to keep the PDF small. */
export async function imagesToPdf(files: File[], page: "a4" | "fit") {
  const { PDFDocument } = await pdfLib();
  const doc = await PDFDocument.create();
  for (const f of files) {
    let bmp: ImageBitmap;
    try {
      bmp = await createImageBitmap(f);
    } catch {
      throw new ToolError("unsupportedImage", { name: f.name });
    }
    const canvas = document.createElement("canvas");
    canvas.width = bmp.width;
    canvas.height = bmp.height;
    const ctx = canvas.getContext("2d")!;
    ctx.fillStyle = "#fff";
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(bmp, 0, 0);
    bmp.close();
    const jpg = await new Promise<Blob>((r, j) =>
      canvas.toBlob(
        (b) => (b ? r(b) : j(new ToolError("unknown"))),
        "image/jpeg",
        0.9,
      ),
    );
    const img = await doc.embedJpg(await jpg.arrayBuffer());
    if (page === "fit") {
      const p = doc.addPage([img.width, img.height]);
      p.drawImage(img, { x: 0, y: 0, width: img.width, height: img.height });
    } else {
      const PW = 595.28;
      const PH = 841.89;
      const M = 28;
      const s = Math.min(
        (PW - 2 * M) / img.width,
        (PH - 2 * M) / img.height,
        1,
      );
      const w = img.width * s;
      const h = img.height * s;
      doc.addPage([PW, PH]).drawImage(img, {
        x: (PW - w) / 2,
        y: (PH - h) / 2,
        width: w,
        height: h,
      });
    }
  }
  return {
    blob: asPdf(await doc.save()),
    name: "images.pdf",
    pages: files.length,
  };
}
