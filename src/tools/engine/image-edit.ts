"use client";

/**
 * Image editing on the main thread (fonts, live previews). Each function takes
 * a decoded source and returns a canvas or a finished file.
 */
import { ToolError } from "./errors";
import { MIME_EXT, baseName, encodableType, type ImageMime } from "./files";
import type { ImageResult } from "./image-ops";

export async function decode(
  file: Blob & { name?: string },
): Promise<ImageBitmap> {
  try {
    return await createImageBitmap(file);
  } catch {
    throw new ToolError("unsupportedImage", { name: file.name ?? "" });
  }
}

export function canvas(w: number, h: number) {
  if (w > 16000 || h > 16000) throw new ToolError("tooLarge");
  const c = document.createElement("canvas");
  c.width = Math.max(1, Math.round(w));
  c.height = Math.max(1, Math.round(h));
  return c;
}

export const toBlob = (
  c: HTMLCanvasElement,
  type: ImageMime = "image/png",
  q = 0.92,
) =>
  new Promise<Blob>((res, rej) =>
    c.toBlob((b) => (b ? res(b) : rej(new ToolError("unknown"))), type, q),
  );

export async function result(
  c: HTMLCanvasElement,
  file: File,
  suffix: string,
  type?: ImageMime,
  q = 0.92,
): Promise<ImageResult> {
  const mime = type ?? encodableType(file);
  const blob = await toBlob(c, mime, q);
  return {
    blob,
    name: `${baseName(file.name)}-${suffix}.${MIME_EXT[mime]}`,
    before: file.size,
  };
}

export const displayFont = () =>
  getComputedStyle(document.body).getPropertyValue("--font-display-face") ||
  "sans-serif";

/* ---------------- compress to a target size ---------------- */

export async function compressToSize(
  file: File,
  targetKB: number,
  format: "image/jpeg" | "image/webp",
) {
  const target = targetKB * 1024;
  // already small enough and in the right format: keep it untouched
  if (file.size <= target && file.type === format) {
    const b0 = await decode(file);
    const kept = {
      blob: file as Blob,
      name: file.name,
      before: file.size,
      w: b0.width,
      h: b0.height,
      scaled: false,
      kept: true,
    };
    b0.close();
    return kept;
  }
  const bmp = await decode(file);
  let scale = 1;
  let best: Blob | null = null;
  for (let attempt = 0; attempt < 12 && !best; attempt++) {
    const c = canvas(bmp.width * scale, bmp.height * scale);
    const x = c.getContext("2d")!;
    x.fillStyle = "#fff"; // JPEG has no transparency
    x.fillRect(0, 0, c.width, c.height);
    x.drawImage(bmp, 0, 0, c.width, c.height);
    // good quality already fits: don't inflate small images by searching upward
    const good = await toBlob(c, format, 0.85);
    if (good.size <= target) {
      best = good;
      c.width = c.height = 0;
      break;
    }
    // binary search the highest quality that fits
    let lo = 0.3;
    let hi = 0.85;
    for (let i = 0; i < 7; i++) {
      const q = (lo + hi) / 2;
      const b = await toBlob(c, format, q);
      if (b.size <= target) {
        best = b;
        lo = q;
      } else hi = q;
    }
    if (!best) {
      const b = await toBlob(c, format, 0.3);
      if (b.size <= target) best = b;
      else scale *= Math.max(0.5, Math.sqrt(target / b.size) * 0.95); // shrink and retry
    }
    c.width = c.height = 0;
  }
  const w = Math.round(bmp.width * scale);
  const h = Math.round(bmp.height * scale);
  bmp.close();
  if (!best) throw new ToolError("cantReach", { kb: targetKB });
  return {
    blob: best,
    name: `${baseName(file.name)}-${targetKB}kb.${MIME_EXT[format]}`,
    before: file.size,
    w,
    h,
    scaled: scale < 1,
  };
}

/* ---------------- rotate / flip ---------------- */

export async function rotateFlip(
  file: File,
  deg: 0 | 90 | 180 | 270,
  flipH: boolean,
  flipV: boolean,
) {
  const bmp = await decode(file);
  const swap = deg % 180 !== 0;
  const c = canvas(
    swap ? bmp.height : bmp.width,
    swap ? bmp.width : bmp.height,
  );
  const x = c.getContext("2d")!;
  x.translate(c.width / 2, c.height / 2);
  x.rotate((deg * Math.PI) / 180);
  x.scale(flipH ? -1 : 1, flipV ? -1 : 1);
  x.drawImage(bmp, -bmp.width / 2, -bmp.height / 2);
  bmp.close();
  return result(c, file, "rotated", undefined, 0.95);
}

/* ---------------- color adjustments ---------------- */

export type Adjust = {
  brightness: number; // -100..100
  contrast: number; // -100..100
  saturation: number; // -100..100
  warmth: number; // -100..100
  sepia: number; // 0..100
  grayscale: number; // 0..100
  vignette: number; // 0..100
};
export const NEUTRAL: Adjust = {
  brightness: 0,
  contrast: 0,
  saturation: 0,
  warmth: 0,
  sepia: 0,
  grayscale: 0,
  vignette: 0,
};

/** Pixel math, so it behaves the same in every browser (Safari lacks ctx.filter). */
export function applyAdjust(c: HTMLCanvasElement, a: Adjust) {
  const x = c.getContext("2d", { willReadFrequently: true })!;
  const img = x.getImageData(0, 0, c.width, c.height);
  const d = img.data;
  const b = a.brightness * 1.28;
  const k =
    (259 * (a.contrast * 1.28 + 255)) / (255 * (259 - a.contrast * 1.28));
  const s = 1 + a.saturation / 100;
  const warm = a.warmth * 0.3;
  const sep = a.sepia / 100;
  const gray = a.grayscale / 100;
  for (let i = 0; i < d.length; i += 4) {
    let r = d[i];
    let g = d[i + 1];
    let bl = d[i + 2];
    r = k * (r + b - 128) + 128;
    g = k * (g + b - 128) + 128;
    bl = k * (bl + b - 128) + 128;
    const l = 0.2126 * r + 0.7152 * g + 0.0722 * bl;
    r = l + (r - l) * s;
    g = l + (g - l) * s;
    bl = l + (bl - l) * s;
    r += warm;
    bl -= warm;
    if (gray) {
      const y = 0.2126 * r + 0.7152 * g + 0.0722 * bl;
      r += (y - r) * gray;
      g += (y - g) * gray;
      bl += (y - bl) * gray;
    }
    if (sep) {
      const sr = 0.393 * r + 0.769 * g + 0.189 * bl;
      const sg = 0.349 * r + 0.686 * g + 0.168 * bl;
      const sb = 0.272 * r + 0.534 * g + 0.131 * bl;
      r += (sr - r) * sep;
      g += (sg - g) * sep;
      bl += (sb - bl) * sep;
    }
    d[i] = r;
    d[i + 1] = g;
    d[i + 2] = bl; // Uint8ClampedArray clamps
  }
  x.putImageData(img, 0, 0);
  if (a.vignette) {
    const grd = x.createRadialGradient(
      c.width / 2,
      c.height / 2,
      Math.min(c.width, c.height) * 0.3,
      c.width / 2,
      c.height / 2,
      Math.hypot(c.width, c.height) / 2,
    );
    grd.addColorStop(0, "rgba(0,0,0,0)");
    grd.addColorStop(1, `rgba(0,0,0,${(a.vignette / 100) * 0.75})`);
    x.fillStyle = grd;
    x.fillRect(0, 0, c.width, c.height);
  }
}

export function drawScaled(bmp: ImageBitmap, maxSide = Infinity) {
  const s = Math.min(1, maxSide / Math.max(bmp.width, bmp.height));
  const c = canvas(bmp.width * s, bmp.height * s);
  c.getContext("2d")!.drawImage(bmp, 0, 0, c.width, c.height);
  return c;
}

export async function adjustFile(file: File, a: Adjust, suffix = "edited") {
  const bmp = await decode(file);
  const c = drawScaled(bmp);
  bmp.close();
  applyAdjust(c, a);
  return result(c, file, suffix, undefined, 0.92);
}

/* ---------------- border & rounded corners ---------------- */

export type Frame = {
  radius: number; // % of the shorter side
  border: number; // % of the shorter side
  borderColor: string;
  padding: number; // % of the shorter side, outer background
  background: string | "transparent";
  shadow: boolean;
  circle: boolean;
};

export function drawFrame(bmp: ImageBitmap | HTMLCanvasElement, f: Frame) {
  const short = Math.min(bmp.width, bmp.height);
  let iw = bmp.width;
  let ih = bmp.height;
  let sx = 0;
  let sy = 0;
  if (f.circle) {
    sx = (iw - short) / 2;
    sy = (ih - short) / 2;
    iw = ih = short;
  }
  const bw = (short * f.border) / 100;
  const pad = (short * f.padding) / 100 + (f.shadow ? short * 0.05 : 0);
  const c = canvas(iw + 2 * (bw + pad), ih + 2 * (bw + pad));
  const x = c.getContext("2d")!;
  if (f.background !== "transparent") {
    x.fillStyle = f.background;
    x.fillRect(0, 0, c.width, c.height);
  }
  const ow = iw + 2 * bw;
  const oh = ih + 2 * bw;
  const r = f.circle ? ow / 2 : (Math.min(ow, oh) * f.radius) / 100;
  const outer = new Path2D();
  outer.roundRect(pad, pad, ow, oh, r);
  if (f.shadow) {
    x.save();
    x.shadowColor = "rgba(0,0,0,.35)";
    x.shadowBlur = short * 0.04;
    x.shadowOffsetY = short * 0.015;
    x.fillStyle = bw ? f.borderColor : "#fff";
    x.fill(outer);
    x.restore();
  }
  if (bw) {
    x.fillStyle = f.borderColor;
    x.fill(outer);
  }
  const inner = new Path2D();
  inner.roundRect(pad + bw, pad + bw, iw, ih, Math.max(0, r - bw));
  x.save();
  x.clip(inner);
  x.drawImage(bmp, sx, sy, iw, ih, pad + bw, pad + bw, iw, ih);
  x.restore();
  return c;
}

/* ---------------- metadata (EXIF) removal, lossless when possible ---------------- */

export type PhotoInfo = {
  gps?: { lat: number; lng: number };
  camera?: string;
  date?: Date;
  software?: string;
  orientation?: number;
  hasMeta: boolean;
};

export async function readPhotoInfo(file: File): Promise<PhotoInfo> {
  try {
    const exifr = await import("exifr");
    const [tags, orientation] = await Promise.all([
      exifr.parse(file, {
        gps: true,
        tiff: true,
        exif: true,
        xmp: true,
        iptc: true,
      }),
      // parse() returns orientation as text ("Rotate 90 CW"); this gives the number
      exifr.orientation(file).catch(() => undefined),
    ]);
    if (!tags) return { hasMeta: false };
    const camera =
      [tags.Make, tags.Model].filter(Boolean).join(" ").trim() || undefined;
    return {
      gps:
        typeof tags.latitude === "number"
          ? { lat: tags.latitude, lng: tags.longitude }
          : undefined,
      camera,
      date:
        tags.DateTimeOriginal instanceof Date
          ? tags.DateTimeOriginal
          : undefined,
      software: tags.Software,
      orientation: typeof orientation === "number" ? orientation : undefined,
      hasMeta: Object.keys(tags).length > 0,
    };
  } catch {
    return { hasMeta: false };
  }
}

/** Removes APP1 (EXIF/XMP), APP12, APP13 (IPTC) and comments; keeps image data and ICC color. */
function stripJpeg(buf: Uint8Array): Uint8Array | null {
  if (buf[0] !== 0xff || buf[1] !== 0xd8) return null;
  const out: Uint8Array[] = [buf.subarray(0, 2)];
  let i = 2;
  while (i < buf.length) {
    if (buf[i] !== 0xff) return null;
    const marker = buf[i + 1];
    if (marker === 0xda) {
      out.push(buf.subarray(i)); // start of scan: rest is image data
      break;
    }
    const len = (buf[i + 2] << 8) | buf[i + 3];
    const drop =
      marker === 0xe1 || marker === 0xec || marker === 0xed || marker === 0xfe;
    if (!drop) out.push(buf.subarray(i, i + 2 + len));
    i += 2 + len;
  }
  return concat(out);
}

/** Removes text chunks and eXIf from a PNG. */
function stripPng(buf: Uint8Array): Uint8Array | null {
  const sig = [137, 80, 78, 71, 13, 10, 26, 10];
  if (!sig.every((v, k) => buf[k] === v)) return null;
  const out: Uint8Array[] = [buf.subarray(0, 8)];
  let i = 8;
  const dv = new DataView(buf.buffer, buf.byteOffset, buf.byteLength);
  while (i < buf.length) {
    const len = dv.getUint32(i);
    const type = String.fromCharCode(...buf.subarray(i + 4, i + 8));
    if (!["tEXt", "iTXt", "zTXt", "eXIf", "tIME"].includes(type))
      out.push(buf.subarray(i, i + 12 + len));
    i += 12 + len;
  }
  return concat(out);
}

/** Removes EXIF and XMP chunks from a WebP and clears their flags. */
function stripWebp(buf: Uint8Array): Uint8Array | null {
  const tag = (k: number) => String.fromCharCode(...buf.subarray(k, k + 4));
  if (tag(0) !== "RIFF" || tag(8) !== "WEBP") return null;
  const dv = new DataView(buf.buffer, buf.byteOffset, buf.byteLength);
  const chunks: Uint8Array[] = [];
  let i = 12;
  while (i < buf.length) {
    const type = tag(i);
    const len = dv.getUint32(i + 4, true);
    const end = i + 8 + len + (len & 1);
    if (type !== "EXIF" && type !== "XMP ") {
      const chunk = buf.slice(i, end);
      if (type === "VP8X") chunk[8] &= ~(0x08 | 0x04); // EXIF and XMP flags
      chunks.push(chunk);
    }
    i = end;
  }
  const body = concat(chunks);
  const head = new Uint8Array(12);
  head.set(buf.subarray(0, 12));
  new DataView(head.buffer).setUint32(4, body.length + 4, true);
  return concat([head, body]);
}

function concat(parts: Uint8Array[]) {
  const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0));
  let o = 0;
  for (const p of parts) {
    out.set(p, o);
    o += p.length;
  }
  return out;
}

export async function removeMetadata(
  file: File,
  info: PhotoInfo,
): Promise<ImageResult & { lossless: boolean }> {
  const buf = new Uint8Array(await file.arrayBuffer());
  // a rotated photo relies on its EXIF orientation: re-draw it upright instead
  const rotated = info.orientation && info.orientation !== 1;
  const stripped = rotated
    ? null
    : file.type === "image/jpeg"
      ? stripJpeg(buf)
      : file.type === "image/png"
        ? stripPng(buf)
        : file.type === "image/webp"
          ? stripWebp(buf)
          : null;
  const name = `${baseName(file.name)}-clean.${MIME_EXT[encodableType(file)]}`;
  if (stripped)
    return {
      blob: new Blob([stripped as BlobPart], { type: file.type }),
      name,
      before: file.size,
      lossless: true,
    };
  const bmp = await decode(file); // applies orientation
  const c = drawScaled(bmp);
  bmp.close();
  const r = await result(c, file, "clean", undefined, 0.95);
  return { ...r, lossless: false };
}

/* ---------------- palette ---------------- */

/** Dominant colors by k-means on a downscaled copy. */
export function palette(bmp: ImageBitmap, k = 6) {
  const c = drawScaled(bmp, 120);
  const d = c
    .getContext("2d", { willReadFrequently: true })!
    .getImageData(0, 0, c.width, c.height).data;
  const px: [number, number, number][] = [];
  for (let i = 0; i < d.length; i += 4)
    if (d[i + 3] > 200) px.push([d[i], d[i + 1], d[i + 2]]);
  if (!px.length) return [];
  // deterministic seeds spread through the pixels
  let centers = Array.from(
    { length: k },
    (_, j) => px[Math.floor(((j + 0.5) * px.length) / k)],
  );
  let counts: number[] = [];
  for (let iter = 0; iter < 12; iter++) {
    const sums = centers.map(() => [0, 0, 0]);
    counts = centers.map(() => 0);
    for (const p of px) {
      let best = 0;
      let bd = Infinity;
      centers.forEach((cn, j) => {
        const dd =
          (p[0] - cn[0]) ** 2 + (p[1] - cn[1]) ** 2 + (p[2] - cn[2]) ** 2;
        if (dd < bd) {
          bd = dd;
          best = j;
        }
      });
      sums[best][0] += p[0];
      sums[best][1] += p[1];
      sums[best][2] += p[2];
      counts[best]++;
    }
    centers = centers.map((cn, j) =>
      counts[j]
        ? (sums[j].map((v) => Math.round(v / counts[j])) as [
            number,
            number,
            number,
          ])
        : cn,
    );
  }
  const total = px.length;
  return centers
    .map((rgb, j) => ({ rgb, share: counts[j] / total }))
    .filter((x) => x.share > 0.01)
    .sort((a, b) => b.share - a.share);
}

export const hex = ([r, g, b]: number[]) =>
  `#${[r, g, b].map((v) => v.toString(16).padStart(2, "0")).join("")}`.toUpperCase();

/* ---------------- favicon ---------------- */

/** Square, centered, `pad` % empty space; optional rounded background. */
export function squareIcon(
  src: ImageBitmap | HTMLCanvasElement,
  size: number,
  opts: { pad: number; bg: string | null; radius: number },
) {
  const c = canvas(size, size);
  const x = c.getContext("2d")!;
  if (opts.bg) {
    x.fillStyle = opts.bg;
    const p = new Path2D();
    p.roundRect(0, 0, size, size, (size * opts.radius) / 100);
    x.fill(p);
  }
  const inner = size * (1 - (2 * opts.pad) / 100);
  const s = inner / Math.max(src.width, src.height);
  const w = src.width * s;
  const h = src.height * s;
  x.imageSmoothingQuality = "high";
  x.drawImage(src, (size - w) / 2, (size - h) / 2, w, h);
  return c;
}

/** ICO file holding PNG images (supported by every current browser and Windows). */
export async function buildIco(pngs: { size: number; data: Uint8Array }[]) {
  const head = new Uint8Array(6 + 16 * pngs.length);
  const dv = new DataView(head.buffer);
  dv.setUint16(2, 1, true);
  dv.setUint16(4, pngs.length, true);
  let offset = head.length;
  pngs.forEach((p, i) => {
    const o = 6 + i * 16;
    head[o] = p.size >= 256 ? 0 : p.size;
    head[o + 1] = p.size >= 256 ? 0 : p.size;
    dv.setUint16(o + 4, 1, true);
    dv.setUint16(o + 6, 32, true);
    dv.setUint32(o + 8, p.data.length, true);
    dv.setUint32(o + 12, offset, true);
    offset += p.data.length;
  });
  return new Blob([head as BlobPart, ...pngs.map((p) => p.data as BlobPart)], {
    type: "image/x-icon",
  });
}
