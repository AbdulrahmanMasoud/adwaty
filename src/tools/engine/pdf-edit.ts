"use client";

import type { PDFDocument, PDFPage } from "pdf-lib";
import { ToolError } from "./errors";
import { baseName } from "./files";
import { parseRanges } from "./pdf-ops";
import { openPdf, renderPage } from "./pdf-render";

const pdfLib = () => import("pdf-lib");

export type PdfResult = {
  blob: Blob;
  name: string;
  pages: number;
  before?: number;
};

async function load(file: File) {
  const { PDFDocument } = await pdfLib();
  try {
    return await PDFDocument.load(await file.arrayBuffer(), {
      updateMetadata: false,
    });
  } catch {
    throw new ToolError("encrypted", { name: file.name });
  }
}

async function done(
  doc: PDFDocument,
  file: File,
  suffix: string,
): Promise<PdfResult> {
  const bytes = await doc.save();
  return {
    blob: new Blob([bytes as BlobPart], { type: "application/pdf" }),
    name: `${baseName(file.name)}-${suffix}.pdf`,
    pages: doc.getPageCount(),
  };
}

/** Pages selected by a range string, or all of them when it's empty. */
function pick(doc: PDFDocument, ranges: string) {
  const all = doc.getPages();
  if (!ranges.trim()) return all;
  return [...new Set(parseRanges(ranges, all.length).flat())].map(
    (i) => all[i],
  );
}

/* ---------- text drawn by the browser (handles Arabic shaping), embedded as PNG ---------- */

async function textPng(
  doc: PDFDocument,
  text: string,
  opts: { sizePt: number; color: string; rtl: boolean; weight?: number },
) {
  const scale = 4; // 4 px per pt keeps it sharp when printed
  const px = opts.sizePt * scale;
  const family =
    getComputedStyle(document.body).getPropertyValue("--font-display-face") ||
    "sans-serif";
  const font = `${opts.weight ?? 700} ${px}px ${family}, Tahoma, sans-serif`;
  try {
    await document.fonts.load(font);
  } catch {
    /* default font */
  }
  const c = document.createElement("canvas");
  const x = c.getContext("2d")!;
  x.font = font;
  const m = x.measureText(text);
  const pad = Math.ceil(px * 0.25);
  const ascent = Math.ceil(m.actualBoundingBoxAscent || px * 0.9);
  const descent = Math.ceil(m.actualBoundingBoxDescent || px * 0.3);
  c.width = Math.max(1, Math.ceil(m.width) + pad * 2);
  c.height = ascent + descent + pad * 2;
  x.font = font;
  x.direction = opts.rtl ? "rtl" : "ltr";
  x.textAlign = opts.rtl ? "right" : "left";
  x.fillStyle = opts.color;
  x.fillText(text, opts.rtl ? c.width - pad : pad, pad + ascent);
  const blob = await new Promise<Blob>((r) =>
    c.toBlob((b) => r(b!), "image/png"),
  );
  const img = await doc.embedPng(await blob.arrayBuffer());
  return { img, w: c.width / scale, h: c.height / scale };
}

/** Visible page box, honoring rotation (what the reader sees). */
function view(page: PDFPage) {
  const { x, y, width, height } = page.getCropBox();
  const rot = ((page.getRotation().angle % 360) + 360) % 360;
  return { x, y, width, height, rot };
}

/**
 * Draws an image so it appears upright at (vx, vy) in the *viewed* page,
 * whatever the page's /Rotate is. (vx, vy) is the bottom-left in view space.
 */
async function drawUpright(
  page: PDFPage,
  img: Awaited<ReturnType<PDFDocument["embedPng"]>>,
  vx: number,
  vy: number,
  w: number,
  h: number,
  extra: { opacity?: number; angle?: number } = {},
) {
  const { degrees } = await pdfLib();
  const v = view(page);
  const W = v.rot % 180 ? v.height : v.width; // viewed size
  const H = v.rot % 180 ? v.width : v.height;
  // rotate a point from view space into page space
  const toPage = (px: number, py: number): [number, number] => {
    switch (v.rot) {
      // /Rotate turns the page clockwise for display
      case 90:
        return [v.x + (H - py), v.y + px];
      case 180:
        return [v.x + (W - px), v.y + (H - py)];
      case 270:
        return [v.x + py, v.y + (W - px)];
      default:
        return [v.x + px, v.y + py];
    }
  };
  const angle = extra.angle ?? 0;
  // rotate the image around its own center in view space, then map to page space
  const cx = vx + w / 2;
  const cy = vy + h / 2;
  const r = (angle * Math.PI) / 180;
  const ox = cx - (w / 2) * Math.cos(r) + (h / 2) * Math.sin(r);
  const oy = cy - (w / 2) * Math.sin(r) - (h / 2) * Math.cos(r);
  const [px, py] = toPage(ox, oy);
  page.drawImage(img, {
    x: px,
    y: py,
    width: w,
    height: h,
    rotate: degrees(angle + v.rot),
    opacity: extra.opacity ?? 1,
  });
}

const viewedSize = (page: PDFPage) => {
  const v = view(page);
  return v.rot % 180
    ? { W: v.height, H: v.width }
    : { W: v.width, H: v.height };
};

/* ---------- tools ---------- */

export async function rotatePdf(
  file: File,
  angle: 90 | 180 | 270,
  ranges: string,
) {
  const { degrees } = await pdfLib();
  const doc = await load(file);
  for (const p of pick(doc, ranges))
    p.setRotation(degrees((p.getRotation().angle + angle) % 360));
  return done(doc, file, "rotated");
}

export async function deletePages(file: File, ranges: string) {
  const doc = await load(file);
  const total = doc.getPageCount();
  const drop = new Set(parseRanges(ranges, total).flat());
  if (drop.size >= total) throw new ToolError("deleteAll");
  [...drop].sort((a, b) => b - a).forEach((i) => doc.removePage(i));
  return done(doc, file, "edited");
}

export type NumberPos =
  | "bottom-center"
  | "bottom-start"
  | "bottom-end"
  | "top-center"
  | "top-start"
  | "top-end";
export type NumberFormat = "n" | "n-of" | "dash";

export async function addPageNumbers(
  file: File,
  o: {
    pos: NumberPos;
    format: NumberFormat;
    arabic: boolean;
    start: number;
    sizePt: number;
    skipFirst: boolean;
  },
) {
  const doc = await load(file);
  const pages = doc.getPages();
  const total = pages.length - (o.skipFirst ? 1 : 0) + o.start - 1;
  const digits = (n: number) =>
    o.arabic ? String(n).replace(/\d/g, (d) => "٠١٢٣٤٥٦٧٨٩"[+d]) : String(n);
  for (const [i, page] of pages.entries()) {
    if (o.skipFirst && i === 0) continue;
    const n = i + o.start - (o.skipFirst ? 1 : 0);
    const label =
      o.format === "n"
        ? digits(n)
        : o.format === "dash"
          ? `- ${digits(n)} -`
          : o.arabic
            ? `${digits(n)} من ${digits(total)}`
            : `${n} / ${total}`;
    const { img, w, h } = await textPng(doc, label, {
      sizePt: o.sizePt,
      color: "#1c1917",
      rtl: o.arabic && o.format === "n-of",
      weight: 600,
    });
    const { W, H } = viewedSize(page);
    const margin = Math.max(18, Math.min(W, H) * 0.04);
    const [v, hpos] = o.pos.split("-") as [
      "top" | "bottom",
      "center" | "start" | "end",
    ];
    // "start" is the reading start: right for Arabic numbering, left otherwise
    const startRight = o.arabic;
    const x =
      hpos === "center"
        ? (W - w) / 2
        : (hpos === "start") !== startRight
          ? margin
          : W - margin - w;
    const y = v === "bottom" ? margin * 0.6 : H - margin * 0.6 - h;
    await drawUpright(page, img, x, y, w, h);
  }
  return done(doc, file, "numbered");
}

export async function watermarkPdf(
  file: File,
  o: {
    kind: "text" | "image";
    text: string;
    image: File | null;
    color: string;
    opacity: number; // 0–100
    size: number; // % of page width
    angle: number;
    layout: "center" | "tile";
    rtl: boolean;
  },
) {
  if (o.kind === "text" && !o.text.trim()) throw new ToolError("needText");
  if (o.kind === "image" && !o.image) throw new ToolError("needImage");
  const doc = await load(file);
  let mark: {
    img: Awaited<ReturnType<PDFDocument["embedPng"]>>;
    w: number;
    h: number;
  };
  if (o.kind === "text")
    mark = await textPng(doc, o.text.trim(), {
      sizePt: 48,
      color: o.color,
      rtl: o.rtl,
    });
  else {
    const bmp = await createImageBitmap(o.image!).catch(() => {
      throw new ToolError("unsupportedImage", { name: o.image!.name });
    });
    const c = document.createElement("canvas");
    c.width = bmp.width;
    c.height = bmp.height;
    c.getContext("2d")!.drawImage(bmp, 0, 0);
    bmp.close();
    const blob = await new Promise<Blob>((r) =>
      c.toBlob((b) => r(b!), "image/png"),
    );
    mark = {
      img: await doc.embedPng(await blob.arrayBuffer()),
      w: c.width,
      h: c.height,
    };
  }
  for (const page of doc.getPages()) {
    const { W, H } = viewedSize(page);
    const w = (W * o.size) / 100;
    const h = (w * mark.h) / mark.w;
    const opts = { opacity: o.opacity / 100, angle: o.angle };
    if (o.layout === "center")
      await drawUpright(page, mark.img, (W - w) / 2, (H - h) / 2, w, h, opts);
    else {
      const stepX = w * 1.6;
      const stepY = h * 3.2;
      for (let y = -stepY / 2, row = 0; y < H; y += stepY, row++)
        for (let x = (row % 2 ? -stepX / 2 : 0) - w / 4; x < W; x += stepX)
          await drawUpright(page, mark.img, x, y, w, h, opts);
    }
  }
  return done(doc, file, "watermarked");
}

/** Trims margins (mm) from every page by shrinking the crop box. */
export async function cropPdf(
  file: File,
  mm: { top: number; right: number; bottom: number; left: number },
  ranges: string,
) {
  const doc = await load(file);
  const pt = (v: number) => (v * 72) / 25.4;
  for (const page of pick(doc, ranges)) {
    const { x, y, width, height, rot } = view(page);
    // margins are given as the reader sees the page; map them to the unrotated box
    const m = {
      t: pt(mm.top),
      r: pt(mm.right),
      b: pt(mm.bottom),
      l: pt(mm.left),
    };
    const [l, b, r, t] =
      rot === 90
        ? [m.t, m.l, m.b, m.r]
        : rot === 180
          ? [m.r, m.t, m.l, m.b]
          : rot === 270
            ? [m.b, m.r, m.t, m.l]
            : [m.l, m.b, m.r, m.t];
    const w = width - l - r;
    const h = height - b - t;
    if (w < 36 || h < 36) throw new ToolError("cropTooBig");
    page.setCropBox(x + l, y + b, w, h);
    page.setMediaBox(x + l, y + b, w, h);
  }
  return done(doc, file, "cropped");
}

/** Forms: bakes field values into the page. Image: re-renders every page as a picture. */
export async function flattenPdf(
  file: File,
  mode: "forms" | "image",
  dpi: number,
) {
  if (mode === "forms") {
    const doc = await load(file);
    try {
      doc.getForm().flatten();
    } catch {
      /* no form */
    }
    return done(doc, file, "flattened");
  }
  const { PDFDocument } = await pdfLib();
  const src = await openPdf(await file.arrayBuffer()).catch(() => {
    throw new ToolError("encrypted", { name: file.name });
  });
  const out = await PDFDocument.create();
  for (let i = 0; i < src.numPages; i++) {
    const page = await src.getPage(i + 1);
    const vp = page.getViewport({ scale: 1 });
    const canvas = await renderPage(src, i, dpi / 72);
    const ctx = canvas.getContext("2d")!;
    ctx.globalCompositeOperation = "destination-over";
    ctx.fillStyle = "#fff";
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    const jpg = await new Promise<Blob>((r) =>
      canvas.toBlob((b) => r(b!), "image/jpeg", 0.88),
    );
    const img = await out.embedJpg(await jpg.arrayBuffer());
    out
      .addPage([vp.width, vp.height])
      .drawImage(img, { x: 0, y: 0, width: vp.width, height: vp.height });
    canvas.width = canvas.height = 0;
  }
  await src.loadingTask.destroy();
  return done(out, file, "flattened");
}

export type PdfMeta = {
  title: string;
  author: string;
  subject: string;
  keywords: string;
  creator: string;
  producer: string;
};

export async function readMetadata(
  file: File,
): Promise<PdfMeta & { pages: number; created?: Date; modified?: Date }> {
  const doc = await load(file);
  return {
    title: doc.getTitle() ?? "",
    author: doc.getAuthor() ?? "",
    subject: doc.getSubject() ?? "",
    keywords: doc.getKeywords() ?? "",
    creator: doc.getCreator() ?? "",
    producer: doc.getProducer() ?? "",
    created: doc.getCreationDate(),
    modified: doc.getModificationDate(),
    pages: doc.getPageCount(),
  };
}

export async function writeMetadata(file: File, m: PdfMeta, clear: boolean) {
  const doc = await load(file);
  const v = clear
    ? {
        title: "",
        author: "",
        subject: "",
        keywords: "",
        creator: "",
        producer: "",
      }
    : m;
  doc.setTitle(v.title, { showInWindowTitleBar: !!v.title });
  doc.setAuthor(v.author);
  doc.setSubject(v.subject);
  doc.setKeywords(
    v.keywords
      .split(/[,،]/)
      .map((k) => k.trim())
      .filter(Boolean),
  );
  doc.setCreator(v.creator);
  doc.setProducer(v.producer);
  doc.setModificationDate(new Date());
  return done(doc, file, "info");
}

/**
 * Places a signature image. `box` is in fractions of the viewed page
 * (x, y from the top-left, w as a share of the width).
 */
export async function signPdf(
  file: File,
  signature: Blob,
  placements: { page: number; box: { x: number; y: number; w: number } }[],
) {
  const doc = await load(file);
  const img = await doc.embedPng(await signature.arrayBuffer());
  const pages = doc.getPages();
  for (const { page: index, box } of placements) {
    const page = pages[index];
    const { W, H } = viewedSize(page);
    const w = box.w * W;
    const h = (w * img.height) / img.width;
    await drawUpright(page, img, box.x * W, H - box.y * H - h, w, h);
  }
  return done(doc, file, "signed");
}
