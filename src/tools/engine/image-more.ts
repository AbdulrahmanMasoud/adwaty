"use client";

/** Image tools that draw on the main thread: split, blur, text, sharpen, avatar, GIF. */
import { ToolError } from "./errors";
import { baseName } from "./files";
import { canvas, decode, displayFont, toBlob } from "./image-edit";

type Src = ImageBitmap | HTMLCanvasElement;

/** The source scaled so its longest side is at most `max`. */
export function scaled(src: Src, max = Infinity) {
  const s = Math.min(1, max / Math.max(src.width, src.height));
  const c = canvas(src.width * s, src.height * s);
  const x = c.getContext("2d")!;
  x.imageSmoothingQuality = "high";
  x.drawImage(src, 0, 0, c.width, c.height);
  return c;
}

/* ---------------- split into a grid ---------------- */

export function splitGrid(src: Src, rows: number, cols: number) {
  const tiles: { c: HTMLCanvasElement; r: number; k: number }[] = [];
  const w = src.width / cols;
  const h = src.height / rows;
  for (let r = 0; r < rows; r++)
    for (let k = 0; k < cols; k++) {
      const c = canvas(Math.round(w), Math.round(h));
      c.getContext("2d")!.drawImage(
        src,
        k * w,
        r * h,
        w,
        h,
        0,
        0,
        c.width,
        c.height,
      );
      tiles.push({ c, r, k });
    }
  return tiles;
}

/* ---------------- blur or pixelate areas ---------------- */

/** Area as fractions of the image (origin top-left). */
export type Area = { x: number; y: number; w: number; h: number };

/**
 * Blur by shrinking and enlarging the area (works everywhere, unlike the
 * canvas `filter` property), or pixelate with smoothing turned off.
 */
export function obscure(
  src: Src,
  areas: Area[],
  mode: "blur" | "pixel",
  strength: number, // 1..10
) {
  const c = scaled(src);
  const x = c.getContext("2d")!;
  for (const a of areas) {
    const ax = Math.round(a.x * c.width);
    const ay = Math.round(a.y * c.height);
    const aw = Math.max(1, Math.round(a.w * c.width));
    const ah = Math.max(1, Math.round(a.h * c.height));
    if (mode === "pixel") {
      const block = Math.max(
        2,
        Math.round((Math.max(c.width, c.height) / 400) * strength * 2),
      );
      const t = canvas(Math.max(1, aw / block), Math.max(1, ah / block));
      t.getContext("2d")!.drawImage(c, ax, ay, aw, ah, 0, 0, t.width, t.height);
      x.imageSmoothingEnabled = false;
      x.drawImage(t, 0, 0, t.width, t.height, ax, ay, aw, ah);
      x.imageSmoothingEnabled = true;
    } else {
      // repeated down/up sampling approximates a strong blur
      const f = Math.max(2, strength * 1.6);
      let t = canvas(Math.max(1, aw / f), Math.max(1, ah / f));
      t.getContext("2d")!.drawImage(c, ax, ay, aw, ah, 0, 0, t.width, t.height);
      for (let i = 0; i < 2; i++) {
        const u = canvas(Math.max(1, t.width / 2), Math.max(1, t.height / 2));
        u.getContext("2d")!.drawImage(t, 0, 0, u.width, u.height);
        const v = canvas(t.width, t.height);
        v.getContext("2d")!.drawImage(u, 0, 0, v.width, v.height);
        t = v;
      }
      x.save();
      x.beginPath();
      x.rect(ax, ay, aw, ah);
      x.clip();
      x.drawImage(t, 0, 0, t.width, t.height, ax, ay, aw, ah);
      x.restore();
    }
  }
  return c;
}

/* ---------------- text on an image ---------------- */

export type TextOpts = {
  text: string;
  /** center of the text block, as fractions */
  x: number;
  y: number;
  sizePct: number; // font size as % of image width
  color: string;
  weight: 400 | 700 | 900;
  outline: boolean;
  box: boolean; // dark rounded box behind
};

export async function loadDisplayFont(weight: number, px: number) {
  const f = `${weight} ${px}px ${displayFont()}, Tahoma, sans-serif`;
  try {
    await document.fonts.load(f);
  } catch {
    /* default font */
  }
  return f;
}

export function drawText(src: Src, o: TextOpts, maxSide = Infinity) {
  const c = scaled(src, maxSide);
  const x = c.getContext("2d")!;
  const lines = o.text.split("\n");
  const size = Math.max(6, (c.width * o.sizePct) / 100);
  x.font = `${o.weight} ${size}px ${displayFont()}, Tahoma, sans-serif`;
  x.textAlign = "center";
  x.textBaseline = "middle";
  x.direction = /[֐-ࣿ]/.test(o.text) ? "rtl" : "ltr";
  const lh = size * 1.25;
  const cx = o.x * c.width;
  const cy = o.y * c.height;
  const top = cy - ((lines.length - 1) * lh) / 2;
  if (o.box) {
    const w = Math.max(...lines.map((l) => x.measureText(l).width));
    const pad = size * 0.35;
    x.fillStyle = "rgba(0,0,0,.55)";
    x.beginPath();
    x.roundRect(
      cx - w / 2 - pad,
      top - lh / 2 - pad / 2,
      w + pad * 2,
      lines.length * lh + pad,
      size * 0.25,
    );
    x.fill();
  }
  for (const [i, line] of lines.entries()) {
    const y = top + i * lh;
    if (o.outline) {
      x.lineJoin = "round";
      x.lineWidth = size * 0.12;
      x.strokeStyle = isLight(o.color) ? "#000" : "#fff";
      x.strokeText(line, cx, y);
    }
    x.fillStyle = o.color;
    x.fillText(line, cx, y);
  }
  return c;
}

function isLight(hexColor: string) {
  const n = parseInt(hexColor.replace("#", "").padEnd(6, "0").slice(0, 6), 16);
  const r = (n >> 16) & 255;
  const g = (n >> 8) & 255;
  const b = n & 255;
  return 0.299 * r + 0.587 * g + 0.114 * b > 150;
}

/* ---------------- sharpen (unsharp mask) ---------------- */

export function sharpen(src: Src, amount: number, maxSide = Infinity) {
  const c = scaled(src, maxSide);
  if (amount <= 0) return c;
  const x = c.getContext("2d", { willReadFrequently: true })!;
  const { width: w, height: h } = c;
  const img = x.getImageData(0, 0, w, h);
  const s = img.data;
  const out = new Uint8ClampedArray(s);
  const k = amount / 100; // 0..2
  // 3x3 box blur as the "unsharp" reference, edge pixels left as they are
  for (let y = 1; y < h - 1; y++) {
    for (let px = 1; px < w - 1; px++) {
      const i = (y * w + px) * 4;
      for (let ch = 0; ch < 3; ch++) {
        let sum = 0;
        for (let dy = -1; dy <= 1; dy++)
          for (let dx = -1; dx <= 1; dx++) sum += s[i + (dy * w + dx) * 4 + ch];
        const blur = sum / 9;
        out[i + ch] = s[i + ch] + (s[i + ch] - blur) * k * 2;
      }
    }
  }
  img.data.set(out);
  x.putImageData(img, 0, 0);
  return c;
}

/* ---------------- profile photo ---------------- */

export type AvatarOpts = {
  size: number;
  shape: "circle" | "square";
  zoom: number; // 1 = the short side fills the frame
  ox: number; // offset of the image center, -1..1
  oy: number;
  bg: string | null; // null = transparent
};

export function avatar(src: Src, o: AvatarOpts) {
  const c = canvas(o.size, o.size);
  const x = c.getContext("2d")!;
  if (o.shape === "circle") {
    x.beginPath();
    x.arc(o.size / 2, o.size / 2, o.size / 2, 0, Math.PI * 2);
    x.clip();
  }
  if (o.bg) {
    x.fillStyle = o.bg;
    x.fillRect(0, 0, o.size, o.size);
  }
  const s = (o.size / Math.min(src.width, src.height)) * o.zoom;
  const w = src.width * s;
  const h = src.height * s;
  // how far the image can move before an edge shows
  const mx = Math.max(0, (w - o.size) / 2);
  const my = Math.max(0, (h - o.size) / 2);
  x.imageSmoothingQuality = "high";
  x.drawImage(
    src,
    (o.size - w) / 2 - o.ox * mx,
    (o.size - h) / 2 - o.oy * my,
    w,
    h,
  );
  return c;
}

/* ---------------- animated GIF ---------------- */

export async function makeGif(
  files: File[],
  o: {
    width: number;
    delayMs: number;
    loop: boolean;
    fit: "contain" | "cover";
  },
) {
  const { GIFEncoder, quantize, applyPalette } = await import("gifenc");
  const bmps: ImageBitmap[] = [];
  for (const f of files) bmps.push(await decode(f));
  // all frames share the first image's shape
  const ratio = bmps[0].height / bmps[0].width;
  const w = Math.max(16, Math.round(o.width));
  const h = Math.max(16, Math.round(w * ratio));
  if (w * h > 1600 * 1600) throw new ToolError("tooLarge");
  const gif = GIFEncoder();
  const c = canvas(w, h);
  const x = c.getContext("2d", { willReadFrequently: true })!;
  for (const b of bmps) {
    x.fillStyle = "#fff";
    x.fillRect(0, 0, w, h);
    const s =
      o.fit === "cover"
        ? Math.max(w / b.width, h / b.height)
        : Math.min(w / b.width, h / b.height);
    const dw = b.width * s;
    const dh = b.height * s;
    x.drawImage(b, (w - dw) / 2, (h - dh) / 2, dw, dh);
    const { data } = x.getImageData(0, 0, w, h);
    const palette = quantize(data, 256);
    gif.writeFrame(applyPalette(data, palette), w, h, {
      palette,
      delay: o.delayMs,
      repeat: o.loop ? 0 : -1,
    });
    b.close();
  }
  gif.finish();
  c.width = c.height = 0;
  const bytes = gif.bytes();
  return {
    blob: new Blob([bytes as BlobPart], { type: "image/gif" }),
    name: `${baseName(files[0].name)}-animated.gif`,
    before: files.reduce((a, f) => a + f.size, 0),
    w,
    h,
  };
}

export { toBlob };
