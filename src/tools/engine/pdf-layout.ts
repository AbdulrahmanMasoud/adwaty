"use client";

/**
 * Page layout and page-as-image operations: resize, n-up, booklet, split
 * scans, grayscale / invert, compress or split to a size, redaction.
 */
import type { PDFDocument, PDFEmbeddedPage, PDFPage } from "pdf-lib";
import type { PDFDocumentProxy } from "pdfjs-dist";
import { ToolError } from "./errors";
import { baseName } from "./files";
import { openPdf, renderPage } from "./pdf-render";

const pdfLib = () => import("pdf-lib");

export type PdfOut = {
  blob: Blob;
  name: string;
  pages: number;
  before?: number;
};

/** Paper sizes in points (1/72 inch), portrait. */
export const PAPER = {
  a4: [595.28, 841.89],
  a3: [841.89, 1190.55],
  a5: [419.53, 595.28],
  letter: [612, 792],
  legal: [612, 1008],
} as const;
export type Paper = keyof typeof PAPER;

const asPdf = (bytes: Uint8Array) =>
  new Blob([bytes as BlobPart], { type: "application/pdf" });

async function loadLib(file: File) {
  const { PDFDocument } = await pdfLib();
  try {
    return await PDFDocument.load(await file.arrayBuffer(), {
      updateMetadata: false,
    });
  } catch {
    throw new ToolError("encrypted", { name: file.name });
  }
}

async function loadJs(file: File) {
  try {
    return await openPdf(await file.arrayBuffer());
  } catch {
    throw new ToolError("encrypted", { name: file.name });
  }
}

async function finish(
  doc: PDFDocument,
  file: File,
  suffix: string,
): Promise<PdfOut> {
  const bytes = await doc.save();
  return {
    blob: asPdf(bytes),
    name: `${baseName(file.name)}-${suffix}.pdf`,
    pages: doc.getPageCount(),
    before: file.size,
  };
}

/* ---------------- geometry: what the reader sees vs. page space ---------------- */

type Box = { x: number; y: number; w: number; h: number };

function pageView(page: PDFPage) {
  const { x, y, width, height } = page.getCropBox();
  const rot = ((page.getRotation().angle % 360) + 360) % 360;
  const turned = rot % 180 !== 0;
  return {
    x,
    y,
    w: width,
    h: height,
    rot,
    vw: turned ? height : width, // viewed width
    vh: turned ? width : height,
  };
}

/** A point in view space (origin bottom-left, y up) → page space. */
function viewToPage(v: ReturnType<typeof pageView>, px: number, py: number) {
  switch (v.rot) {
    case 90:
      return [v.x + (v.vh - py), v.y + px];
    case 180:
      return [v.x + (v.vw - px), v.y + (v.vh - py)];
    case 270:
      return [v.x + py, v.y + (v.vw - px)];
    default:
      return [v.x + px, v.y + py];
  }
}

/** A rectangle in view space → the matching rectangle in page space. */
function viewRectToPage(v: ReturnType<typeof pageView>, r: Box): Box {
  const a = viewToPage(v, r.x, r.y);
  const b = viewToPage(v, r.x + r.w, r.y + r.h);
  const x = Math.min(a[0], b[0]);
  const y = Math.min(a[1], b[1]);
  return { x, y, w: Math.abs(a[0] - b[0]), h: Math.abs(a[1] - b[1]) };
}

/**
 * Draws an embedded page upright and centered inside `box` on `target`,
 * scaled to fit, honoring the source page's /Rotate.
 */
async function placeFit(
  target: PDFPage,
  emb: PDFEmbeddedPage,
  src: ReturnType<typeof pageView>,
  box: Box,
) {
  const { degrees } = await pdfLib();
  const s = Math.min(box.w / src.vw, box.h / src.vh);
  const dx = box.x + (box.w - src.vw * s) / 2;
  const dy = box.y + (box.h - src.vh * s) / 2;
  // drawPage rotates counter-clockwise around (x, y); /Rotate is clockwise
  const at: Record<number, [number, number]> = {
    0: [dx, dy],
    90: [dx, dy + src.w * s],
    180: [dx + src.w * s, dy + src.h * s],
    270: [dx + src.h * s, dy],
  };
  const [x, y] = at[src.rot];
  target.drawPage(emb, {
    x,
    y,
    xScale: s,
    yScale: s,
    rotate: degrees(-src.rot),
  });
}

async function embedAll(out: PDFDocument, pages: PDFPage[]) {
  return out.embedPages(
    pages,
    pages.map((p) => {
      const { x, y, width, height } = p.getCropBox();
      return { left: x, bottom: y, right: x + width, top: y + height };
    }),
  );
}

/** Sheet size for a paper and orientation; "auto" follows the source page. */
function sheetSize(
  paper: Paper,
  orient: "portrait" | "landscape" | "auto",
  srcLandscape: boolean,
): [number, number] {
  const [w, h] = PAPER[paper];
  const land = orient === "auto" ? srcLandscape : orient === "landscape";
  return land ? [h, w] : [w, h];
}

const MM = 72 / 25.4;

/* ---------------- resize pages ---------------- */

export async function resizePdf(
  file: File,
  o: {
    paper: Paper;
    orient: "portrait" | "landscape" | "auto";
    marginMm: number;
  },
) {
  const { PDFDocument } = await pdfLib();
  const src = await loadLib(file);
  const out = await PDFDocument.create();
  const pages = src.getPages();
  const embedded = await embedAll(out, pages);
  const m = o.marginMm * MM;
  for (const [i, p] of pages.entries()) {
    const v = pageView(p);
    const [W, H] = sheetSize(o.paper, o.orient, v.vw > v.vh);
    const page = out.addPage([W, H]);
    await placeFit(page, embedded[i], v, {
      x: m,
      y: m,
      w: W - 2 * m,
      h: H - 2 * m,
    });
  }
  return finish(out, file, o.paper);
}

/* ---------------- several pages per sheet ---------------- */

export async function nUpPdf(
  file: File,
  o: { perSheet: 2 | 4 | 6 | 9; paper: Paper; rtl: boolean; border: boolean },
) {
  const { PDFDocument, rgb } = await pdfLib();
  const src = await loadLib(file);
  const out = await PDFDocument.create();
  const pages = src.getPages();
  const embedded = await embedAll(out, pages);
  const first = pageView(pages[0]);
  const srcLand = first.vw > first.vh;
  // grid and sheet orientation that suit portrait pages (flipped for landscape ones)
  const grids = { 2: [2, 1], 4: [2, 2], 6: [3, 2], 9: [3, 3] } as const;
  let [cols, rows]: number[] = [...grids[o.perSheet]];
  let landSheet = o.perSheet === 2 || o.perSheet === 6;
  if (srcLand && (o.perSheet === 2 || o.perSheet === 6)) {
    [cols, rows] = [rows, cols];
    landSheet = false;
  }
  const [W, H] = sheetSize(
    o.paper,
    landSheet ? "landscape" : "portrait",
    false,
  );
  const margin = 18;
  const gap = 8;
  const cw = (W - 2 * margin - (cols - 1) * gap) / cols;
  const ch = (H - 2 * margin - (rows - 1) * gap) / rows;
  const per = cols * rows;
  for (let start = 0; start < pages.length; start += per) {
    const sheet = out.addPage([W, H]);
    for (let k = 0; k < per && start + k < pages.length; k++) {
      const r = Math.floor(k / cols);
      const c0 = k % cols;
      const c = o.rtl ? cols - 1 - c0 : c0;
      const box = {
        x: margin + c * (cw + gap),
        y: H - margin - (r + 1) * ch - r * gap,
        w: cw,
        h: ch,
      };
      await placeFit(
        sheet,
        embedded[start + k],
        pageView(pages[start + k]),
        box,
      );
      if (o.border)
        sheet.drawRectangle({
          x: box.x,
          y: box.y,
          width: box.w,
          height: box.h,
          borderColor: rgb(0.75, 0.75, 0.75),
          borderWidth: 0.5,
        });
    }
  }
  return finish(out, file, `${o.perSheet}up`);
}

/* ---------------- booklet ---------------- */

/** Page order for a folded booklet; -1 is a blank. */
export function bookletOrder(n: number, rtl: boolean) {
  const total = Math.ceil(n / 4) * 4;
  const at = (i: number) => (i < n ? i : -1);
  const sides: [number, number][] = [];
  for (let k = 0; k < total / 4; k++) {
    const front: [number, number] = [at(total - 1 - 2 * k), at(2 * k)];
    const back: [number, number] = [at(2 * k + 1), at(total - 2 - 2 * k)];
    sides.push(rtl ? [front[1], front[0]] : front);
    sides.push(rtl ? [back[1], back[0]] : back);
  }
  return sides;
}

export async function bookletPdf(
  file: File,
  o: { paper: Paper; rtl: boolean },
) {
  const { PDFDocument } = await pdfLib();
  const src = await loadLib(file);
  const out = await PDFDocument.create();
  const pages = src.getPages();
  const embedded = await embedAll(out, pages);
  const [W, H] = sheetSize(o.paper, "landscape", false);
  const half = W / 2;
  for (const [left, right] of bookletOrder(pages.length, o.rtl)) {
    const sheet = out.addPage([W, H]);
    for (const [i, x] of [
      [left, 0],
      [right, half],
    ] as const) {
      if (i < 0) continue;
      await placeFit(sheet, embedded[i], pageView(pages[i]), {
        x: x + 12,
        y: 12,
        w: half - 24,
        h: H - 24,
      });
    }
  }
  return finish(out, file, "booklet");
}

/* ---------------- split double-page scans ---------------- */

export async function splitScanPages(
  file: File,
  o: { cut: "vertical" | "horizontal"; rtl: boolean },
) {
  const { PDFDocument } = await pdfLib();
  const src = await loadLib(file);
  const out = await PDFDocument.create();
  const n = src.getPageCount();
  const idx = [...Array(n).keys()];
  // each source page is copied twice, then each copy is cropped to one half
  const copies = await out.copyPages(src, [...idx, ...idx]);
  for (let i = 0; i < n; i++) {
    const v = pageView(src.getPage(i));
    const halves: Box[] =
      o.cut === "vertical"
        ? [
            { x: 0, y: 0, w: v.vw / 2, h: v.vh }, // left
            { x: v.vw / 2, y: 0, w: v.vw / 2, h: v.vh }, // right
          ]
        : [
            { x: 0, y: v.vh / 2, w: v.vw, h: v.vh / 2 }, // top
            { x: 0, y: 0, w: v.vw, h: v.vh / 2 }, // bottom
          ];
    // reading order: right half first in right-to-left books
    const order =
      o.cut === "vertical" && o.rtl ? [halves[1], halves[0]] : halves;
    for (const [k, half] of order.entries()) {
      const page = out.addPage(copies[k === 0 ? i : n + i]);
      const r = viewRectToPage(v, half);
      page.setCropBox(r.x, r.y, r.w, r.h);
      page.setMediaBox(r.x, r.y, r.w, r.h);
    }
  }
  return finish(out, file, "split");
}

/* ---------------- pages as images ---------------- */

type Canvas = HTMLCanvasElement;

const jpeg = (c: Canvas, q: number) =>
  new Promise<Blob>((res, rej) =>
    c.toBlob(
      (b) => (b ? res(b) : rej(new ToolError("unknown"))),
      "image/jpeg",
      q,
    ),
  );

function whiteBehind(c: Canvas) {
  const x = c.getContext("2d")!;
  x.globalCompositeOperation = "destination-over";
  x.fillStyle = "#fff";
  x.fillRect(0, 0, c.width, c.height);
  x.globalCompositeOperation = "source-over";
}

/** Pixel filters done by hand: canvas `filter` is missing in older Safari. */
export function filterPixels(c: Canvas, kind: "gray" | "invert" | "bw") {
  const x = c.getContext("2d", { willReadFrequently: true })!;
  const img = x.getImageData(0, 0, c.width, c.height);
  const d = img.data;
  for (let i = 0; i < d.length; i += 4) {
    if (kind === "invert") {
      d[i] = 255 - d[i];
      d[i + 1] = 255 - d[i + 1];
      d[i + 2] = 255 - d[i + 2];
      continue;
    }
    let g = 0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2];
    if (kind === "bw") g = g > 160 ? 255 : 0;
    d[i] = d[i + 1] = d[i + 2] = g;
  }
  x.putImageData(img, 0, 0);
}

/** Largest scale that keeps a page under ~4 megapixels (memory on phones). */
function safeScale(vw: number, vh: number, dpi: number) {
  const s = dpi / 72;
  const px = vw * s * vh * s;
  return px > 4e6 ? s * Math.sqrt(4e6 / px) : s;
}

async function renderView(doc: PDFDocumentProxy, i: number, dpi: number) {
  const page = await doc.getPage(i + 1);
  const vp = page.getViewport({ scale: 1 });
  const c = await renderPage(doc, i, safeScale(vp.width, vp.height, dpi));
  whiteBehind(c);
  return { c, vw: vp.width, vh: vp.height };
}

async function imagesToDoc(pages: { jpg: Blob; vw: number; vh: number }[]) {
  const { PDFDocument } = await pdfLib();
  const out = await PDFDocument.create();
  for (const p of pages) {
    const img = await out.embedJpg(await p.jpg.arrayBuffer());
    out
      .addPage([p.vw, p.vh])
      .drawImage(img, { x: 0, y: 0, width: p.vw, height: p.vh });
  }
  return out;
}

/** Re-renders every page as a picture through a pixel filter. */
export async function filterPdf(
  file: File,
  kind: "gray" | "invert" | "bw",
  dpi: number,
) {
  const doc = await loadJs(file);
  const pages = [];
  for (let i = 0; i < doc.numPages; i++) {
    const { c, vw, vh } = await renderView(doc, i, dpi);
    filterPixels(c, kind);
    pages.push({ jpg: await jpeg(c, kind === "bw" ? 0.8 : 0.85), vw, vh });
    c.width = c.height = 0;
  }
  await doc.loadingTask.destroy();
  const suffix = { gray: "gray", invert: "inverted", bw: "bw" }[kind];
  return finish(await imagesToDoc(pages), file, suffix);
}

/* ---------------- compress to a target size ---------------- */

/** Best JPEG of `c` that fits `budget` bytes, shrinking the image if it must. */
async function fitJpeg(c: Canvas, budget: number) {
  let src = c;
  for (let round = 0; round < 6; round++) {
    let best: Blob | null = null;
    const top = await jpeg(src, 0.75);
    if (top.size <= budget) best = top;
    else {
      let lo = 0.2;
      let hi = 0.75;
      for (let k = 0; k < 6; k++) {
        const q = (lo + hi) / 2;
        const b = await jpeg(src, q);
        if (b.size <= budget) {
          best = b;
          lo = q;
        } else hi = q;
      }
    }
    if (best) {
      if (src !== c) src.width = src.height = 0;
      return best;
    }
    const low = await jpeg(src, 0.2);
    const f = Math.max(0.4, Math.sqrt(budget / low.size) * 0.92);
    const next = document.createElement("canvas");
    next.width = Math.max(16, Math.round(src.width * f));
    next.height = Math.max(16, Math.round(src.height * f));
    if (next.width <= 16 || next.height <= 16) break;
    next.getContext("2d")!.drawImage(src, 0, 0, next.width, next.height);
    if (src !== c) src.width = src.height = 0;
    src = next;
  }
  return null;
}

export async function compressPdfToSize(
  file: File,
  targetKB: number,
  o: { gray: boolean },
): Promise<PdfOut & { kept?: boolean }> {
  const target = targetKB * 1024;
  if (file.size <= target)
    return {
      blob: file,
      name: file.name,
      pages: 0,
      before: file.size,
      kept: true,
    };
  const doc = await loadJs(file);
  const n = doc.numPages;
  const dpi = 150;
  // first pass: how much each page "weighs" at good quality
  const first: { jpg: Blob; vw: number; vh: number }[] = [];
  for (let i = 0; i < n; i++) {
    const { c, vw, vh } = await renderView(doc, i, dpi);
    if (o.gray) filterPixels(c, "gray");
    first.push({ jpg: await jpeg(c, 0.75), vw, vh });
    c.width = c.height = 0;
  }
  const overhead = 2048 + n * 600;
  let budget = target - overhead;
  if (budget < n * 2048) {
    await doc.loadingTask.destroy();
    throw new ToolError("cantReach", { kb: targetKB });
  }
  const total = first.reduce((a, p) => a + p.jpg.size, 0);
  let pages = first;
  for (let attempt = 0; attempt < 3; attempt++) {
    if (total > budget || attempt > 0) {
      // second pass: give each page a share of the budget by its weight
      pages = [];
      for (let i = 0; i < n; i++) {
        const share = (budget * first[i].jpg.size) / total;
        const { c, vw, vh } = await renderView(doc, i, dpi);
        if (o.gray) filterPixels(c, "gray");
        const jpg = await fitJpeg(c, share);
        c.width = c.height = 0;
        if (!jpg) {
          await doc.loadingTask.destroy();
          throw new ToolError("cantReach", { kb: targetKB });
        }
        pages.push({ jpg, vw, vh });
      }
    }
    const out = await imagesToDoc(pages);
    const res = await finish(out, file, `${targetKB}kb`);
    if (res.blob.size <= target) {
      await doc.loadingTask.destroy();
      return res;
    }
    budget *= (target / res.blob.size) * 0.97; // overhead was underestimated
  }
  await doc.loadingTask.destroy();
  throw new ToolError("cantReach", { kb: targetKB });
}

/* ---------------- split by size ---------------- */

export async function splitPdfBySize(file: File, maxKB: number) {
  const { PDFDocument } = await pdfLib();
  const src = await loadLib(file);
  const limit = maxKB * 1024;
  const n = src.getPageCount();
  const build = async (idx: number[]) => {
    const d = await PDFDocument.create();
    (await d.copyPages(src, idx)).forEach((p) => d.addPage(p));
    return d.save();
  };
  const parts: { bytes: Uint8Array; from: number; to: number }[] = [];
  let cur: number[] = [];
  let curBytes: Uint8Array | null = null;
  for (let i = 0; i < n; i++) {
    const bytes = await build([...cur, i]);
    if (bytes.length <= limit || cur.length === 0) {
      cur.push(i);
      curBytes = bytes;
      continue;
    }
    parts.push({ bytes: curBytes!, from: cur[0], to: cur.at(-1)! });
    cur = [i];
    curBytes = await build(cur);
  }
  if (cur.length)
    parts.push({ bytes: curBytes!, from: cur[0], to: cur.at(-1)! });
  const base = baseName(file.name);
  return parts.map((p, k) => ({
    blob: asPdf(p.bytes),
    name: `${base}-part${k + 1}.pdf`,
    from: p.from + 1,
    to: p.to + 1,
    over: p.bytes.length > limit,
  }));
}

/* ---------------- redaction ---------------- */

/** Boxes in view space, as fractions of the page (origin top-left). */
export type RedactBox = { x: number; y: number; w: number; h: number };

/**
 * Pages with boxes are re-rendered as pictures with the boxes burned in, so the
 * text underneath is really gone. Other pages are copied untouched.
 */
export async function redactPdf(
  file: File,
  boxes: Record<number, RedactBox[]>,
  dpi: number,
) {
  const { PDFDocument } = await pdfLib();
  const src = await loadLib(file);
  const js = await loadJs(file);
  const out = await PDFDocument.create();
  const marked = Object.keys(boxes)
    .map(Number)
    .filter((i) => boxes[i]?.length);
  if (!marked.length) {
    await js.loadingTask.destroy();
    throw new ToolError("needBoxes");
  }
  for (let i = 0; i < src.getPageCount(); i++) {
    const list = boxes[i];
    if (!list?.length) {
      const [p] = await out.copyPages(src, [i]);
      out.addPage(p);
      continue;
    }
    const { c, vw, vh } = await renderView(js, i, dpi);
    const x = c.getContext("2d")!;
    x.fillStyle = "#000";
    for (const b of list)
      x.fillRect(b.x * c.width, b.y * c.height, b.w * c.width, b.h * c.height);
    const img = await out.embedJpg(await (await jpeg(c, 0.9)).arrayBuffer());
    c.width = c.height = 0;
    out.addPage([vw, vh]).drawImage(img, { x: 0, y: 0, width: vw, height: vh });
  }
  await js.loadingTask.destroy();
  // the old title/author could also hold the hidden information
  out.setTitle("");
  out.setAuthor("");
  out.setSubject("");
  out.setKeywords([]);
  out.setProducer("");
  out.setCreator("");
  return { ...(await finish(out, file, "redacted")), redacted: marked.length };
}
