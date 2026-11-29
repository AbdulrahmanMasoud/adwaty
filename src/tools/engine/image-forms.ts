"use client";

/** Photos and signatures for online application forms: exact pixels and file size. */
import { ToolError } from "./errors";
import { baseName } from "./files";
import { canvas, decode, displayFont, toBlob } from "./image-edit";

export type FormPhotoOpts = {
  width: number;
  height: number;
  minKB: number;
  maxKB: number;
  /** where to keep when cropping to the new shape */
  focus: "top" | "center";
  name: string;
  date: string;
};

/** Highest JPEG quality whose size lands between min and max. */
async function fitBetween(c: HTMLCanvasElement, minKB: number, maxKB: number) {
  const max = maxKB * 1024;
  const min = minKB * 1024;
  const best = await toBlob(c, "image/jpeg", 0.95);
  if (best.size <= max) {
    if (best.size >= min) return best;
    const top = await toBlob(c, "image/jpeg", 1);
    if (top.size >= min && top.size <= max) return top;
    throw new ToolError("underMin", { kb: minKB });
  }
  let lo = 0.1;
  let hi = 0.95;
  let found: Blob | null = null;
  for (let i = 0; i < 9; i++) {
    const q = (lo + hi) / 2;
    const b = await toBlob(c, "image/jpeg", q);
    if (b.size <= max) {
      found = b;
      lo = q;
    } else hi = q;
  }
  if (!found) throw new ToolError("cantReach", { kb: maxKB });
  if (found.size < min) throw new ToolError("underMin", { kb: minKB });
  return found;
}

/** Name and date in a white strip along the bottom, as many exam forms ask. */
async function drawCaption(c: HTMLCanvasElement, lines: string[]) {
  if (!lines.length) return;
  const x = c.getContext("2d")!;
  const stripH = Math.round(c.height * (lines.length > 1 ? 0.2 : 0.12));
  const lineH = stripH / lines.length;
  const family = displayFont();
  x.fillStyle = "#fff";
  x.fillRect(0, c.height - stripH, c.width, stripH);
  x.fillStyle = "#000";
  x.textAlign = "center";
  x.textBaseline = "middle";
  for (const [i, line] of lines.entries()) {
    let size = Math.floor(lineH * 0.72);
    const font = (s: number) => `700 ${s}px ${family}, Tahoma, sans-serif`;
    try {
      await document.fonts.load(font(size));
    } catch {
      /* default font */
    }
    x.font = font(size);
    while (size > 6 && x.measureText(line).width > c.width * 0.94) {
      size--;
      x.font = font(size);
    }
    x.direction = /[֐-ࣿ]/.test(line) ? "rtl" : "ltr";
    x.fillText(line, c.width / 2, c.height - stripH + lineH * (i + 0.5));
  }
}

export async function formPhoto(file: File, o: FormPhotoOpts) {
  if (!o.width || !o.height) throw new ToolError("needSize");
  if (o.minKB > o.maxKB) throw new ToolError("badRange");
  const bmp = await decode(file);
  const c = canvas(o.width, o.height);
  const x = c.getContext("2d")!;
  x.fillStyle = "#fff";
  x.fillRect(0, 0, c.width, c.height);
  // cover: fill the whole frame, crop what's left over
  const s = Math.max(c.width / bmp.width, c.height / bmp.height);
  const w = bmp.width * s;
  const h = bmp.height * s;
  const dy = o.focus === "top" ? 0 : (c.height - h) / 2;
  x.imageSmoothingQuality = "high";
  x.drawImage(bmp, (c.width - w) / 2, dy, w, h);
  bmp.close();
  await drawCaption(c, [o.name.trim(), o.date.trim()].filter(Boolean));
  const blob = await fitBetween(c, o.minKB, o.maxKB);
  c.width = c.height = 0;
  return {
    blob,
    name: `${baseName(file.name)}-${o.width}x${o.height}.jpg`,
    before: file.size,
  };
}

/** Photo on top, signature under it, in one JPEG no bigger than maxKB. */
export async function joinPhotoSignature(
  photo: File,
  signature: File,
  o: { width: number; maxKB: number },
) {
  if (!o.width) throw new ToolError("needSize");
  const a = await decode(photo);
  const b = await decode(signature);
  const ha = Math.round((a.height * o.width) / a.width);
  const hb = Math.round((b.height * o.width) / b.width);
  const gap = Math.round(o.width * 0.04);
  const c = canvas(o.width, ha + gap + hb);
  const x = c.getContext("2d")!;
  x.fillStyle = "#fff";
  x.fillRect(0, 0, c.width, c.height);
  x.imageSmoothingQuality = "high";
  x.drawImage(a, 0, 0, o.width, ha);
  x.drawImage(b, 0, ha + gap, o.width, hb);
  a.close();
  b.close();
  const blob = await fitBetween(c, 0, o.maxKB);
  const out = {
    blob,
    name: `${baseName(photo.name)}-with-signature.jpg`,
    before: photo.size + signature.size,
    w: c.width,
    h: c.height,
  };
  c.width = c.height = 0;
  return out;
}
