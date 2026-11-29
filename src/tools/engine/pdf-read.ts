"use client";

import { ToolError } from "./errors";
import { baseName } from "./files";
import { parseRanges } from "./pdf-ops";
import { openPdf, pdfjs, renderPage } from "./pdf-render";

async function open(file: File) {
  try {
    return await openPdf(await file.arrayBuffer());
  } catch {
    throw new ToolError("encrypted", { name: file.name });
  }
}

/** Text of each page, lines rebuilt from pdf.js text items. */
export async function pdfText(file: File) {
  const doc = await open(file);
  const pages: string[] = [];
  for (let i = 1; i <= doc.numPages; i++) {
    const page = await doc.getPage(i);
    const content = await page.getTextContent();
    let text = "";
    for (const item of content.items) {
      if (!("str" in item)) continue;
      text += item.str;
      if (item.hasEOL) text += "\n";
      else if (item.str && !/\s$/.test(item.str)) text += " ";
    }
    pages.push(
      text
        .replace(/[ \t]+\n/g, "\n")
        .replace(/\n{3,}/g, "\n\n")
        .trim(),
    );
    page.cleanup();
  }
  await doc.loadingTask.destroy();
  return pages;
}

export async function pdfToImages(
  file: File,
  o: { dpi: number; format: "image/jpeg" | "image/png"; ranges: string },
) {
  const doc = await open(file);
  const list = o.ranges.trim()
    ? [...new Set(parseRanges(o.ranges, doc.numPages).flat())]
    : [...Array(doc.numPages).keys()];
  const out: { blob: Blob; name: string; page: number }[] = [];
  const ext = o.format === "image/png" ? "png" : "jpg";
  for (const i of list) {
    const c = await renderPage(doc, i, o.dpi / 72);
    if (o.format === "image/jpeg") {
      const x = c.getContext("2d")!;
      x.globalCompositeOperation = "destination-over";
      x.fillStyle = "#fff";
      x.fillRect(0, 0, c.width, c.height);
    }
    const blob = await new Promise<Blob>((r) =>
      c.toBlob((b) => r(b!), o.format, 0.9),
    );
    c.width = c.height = 0;
    out.push({
      blob,
      name: `${baseName(file.name)}-${String(i + 1).padStart(3, "0")}.${ext}`,
      page: i + 1,
    });
  }
  await doc.loadingTask.destroy();
  return out;
}

export async function reorderPdf(file: File, order: number[]) {
  const { PDFDocument } = await import("pdf-lib");
  let src;
  try {
    src = await PDFDocument.load(await file.arrayBuffer(), {
      updateMetadata: false,
    });
  } catch {
    throw new ToolError("encrypted", { name: file.name });
  }
  const out = await PDFDocument.create();
  (await out.copyPages(src, order)).forEach((p) => out.addPage(p));
  const bytes = await out.save();
  return {
    blob: new Blob([bytes as BlobPart], { type: "application/pdf" }),
    name: `${baseName(file.name)}-reordered.pdf`,
    pages: order.length,
  };
}

type PdfImage = {
  width: number;
  height: number;
  bitmap?: ImageBitmap;
  data?: Uint8ClampedArray | Uint8Array;
  kind?: number;
};

function imageToCanvas(img: PdfImage) {
  const c = document.createElement("canvas");
  c.width = img.width;
  c.height = img.height;
  const x = c.getContext("2d")!;
  if (img.bitmap) {
    x.drawImage(img.bitmap, 0, 0);
    return c;
  }
  if (!img.data) return null;
  const out = x.createImageData(img.width, img.height);
  const d = out.data;
  const src = img.data;
  const n = img.width * img.height;
  if (img.kind === 3) d.set(src.subarray(0, n * 4));
  else if (img.kind === 2)
    for (let i = 0, j = 0; i < n; i++, j += 3) {
      d[i * 4] = src[j];
      d[i * 4 + 1] = src[j + 1];
      d[i * 4 + 2] = src[j + 2];
      d[i * 4 + 3] = 255;
    }
  else if (img.kind === 1) {
    // 1 bit per pixel, rows padded to whole bytes
    const rowBytes = (img.width + 7) >> 3;
    for (let y = 0; y < img.height; y++)
      for (let xx = 0; xx < img.width; xx++) {
        const bit = (src[y * rowBytes + (xx >> 3)] >> (7 - (xx & 7))) & 1;
        const k = (y * img.width + xx) * 4;
        d[k] = d[k + 1] = d[k + 2] = bit ? 255 : 0;
        d[k + 3] = 255;
      }
  } else return null;
  x.putImageData(out, 0, 0);
  return c;
}

/** Every embedded picture (deduplicated), as PNG. Tiny images like bullets are skipped. */
export async function extractPdfImages(file: File, minSide = 32) {
  const { OPS } = await pdfjs();
  const doc = await open(file);
  const seen = new Set<string>();
  const out: { blob: Blob; name: string; w: number; h: number }[] = [];
  for (let p = 1; p <= doc.numPages; p++) {
    const page = await doc.getPage(p);
    const ops = await page.getOperatorList();
    for (let i = 0; i < ops.fnArray.length; i++) {
      const fn = ops.fnArray[i];
      let img: PdfImage | null = null;
      let key = "";
      if (fn === OPS.paintImageXObject || fn === OPS.paintImageXObjectRepeat) {
        const name = ops.argsArray[i][0] as string;
        key = name.startsWith("g_") ? name : `${p}:${name}`;
        if (seen.has(key)) continue;
        const store = name.startsWith("g_") ? page.commonObjs : page.objs;
        img = await new Promise<PdfImage>((res) => store.get(name, res));
      } else if (fn === OPS.paintInlineImageXObject) {
        img = ops.argsArray[i][0] as PdfImage;
        key = `${p}:inline:${i}`;
      }
      if (!img || !key) continue;
      seen.add(key);
      if (img.width < minSide || img.height < minSide) continue;
      const c = imageToCanvas(img);
      if (!c) continue;
      const blob = await new Promise<Blob>((r) =>
        c.toBlob((b) => r(b!), "image/png"),
      );
      // the same picture used on several pages is saved once
      const digest = await crypto.subtle.digest(
        "SHA-1",
        await blob.arrayBuffer(),
      );
      const hash = [...new Uint8Array(digest)]
        .map((x) => x.toString(16).padStart(2, "0"))
        .join("");
      if (seen.has(hash)) {
        c.width = c.height = 0;
        continue;
      }
      seen.add(hash);
      out.push({
        blob,
        name: `${baseName(file.name)}-p${p}-${out.length + 1}.png`,
        w: img.width,
        h: img.height,
      });
      c.width = c.height = 0;
    }
    page.cleanup();
  }
  await doc.loadingTask.destroy();
  return out;
}

export async function zipFiles(
  files: { name: string; blob: Blob }[],
  name: string,
) {
  const { zipSync } = await import("fflate");
  const entries: Record<string, Uint8Array> = {};
  for (const f of files)
    entries[f.name] = new Uint8Array(await f.blob.arrayBuffer());
  const zip = zipSync(entries, { level: 0 }); // images are already compressed
  return {
    blob: new Blob([zip as BlobPart], { type: "application/zip" }),
    name,
  };
}
