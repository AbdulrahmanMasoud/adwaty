"use client";

/**
 * Background removal, browser side: get a mask from the worker for a small
 * copy, then cut the full-size original with it on the device.
 */
import { ToolError } from "./errors";
import { canvas, decode, toBlob } from "./image-edit";
import { BG_MAX_BYTES, bgScale } from "./remove-bg";
import { postTool } from "./server-tool";

/** Sends a ≤1024 px copy and gets back a greyscale mask of that size. */
export async function fetchMask(bmp: ImageBitmap) {
  const k = bgScale(bmp.width, bmp.height);
  const c = canvas(bmp.width * k, bmp.height * k);
  const ctx = c.getContext("2d")!;
  ctx.fillStyle = "#fff";
  ctx.fillRect(0, 0, c.width, c.height);
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(bmp, 0, 0, c.width, c.height);
  const small = await toBlob(c, "image/jpeg", 0.92);
  if (small.size > BG_MAX_BYTES) throw new ToolError("tooLarge");
  const form = new FormData();
  form.set("file", small, "image.jpg");
  const res = await postTool("/api/tools/remove-bg", form);
  return decode(await res.blob());
}

/**
 * The original at `scale`, with the mask (scaled up smoothly) as its alpha,
 * over the chosen background.
 */
export function cutout(
  src: ImageBitmap,
  mask: ImageBitmap,
  fill: string | null,
  scale = 1,
) {
  const w = Math.max(1, Math.round(src.width * scale));
  const h = Math.max(1, Math.round(src.height * scale));
  const m = canvas(w, h);
  const mctx = m.getContext("2d", { willReadFrequently: true })!;
  mctx.imageSmoothingQuality = "high";
  mctx.drawImage(mask, 0, 0, w, h);
  const alpha = mctx.getImageData(0, 0, w, h).data;

  const c = canvas(w, h);
  const ctx = c.getContext("2d", { willReadFrequently: true })!;
  ctx.drawImage(src, 0, 0, w, h);
  const img = ctx.getImageData(0, 0, w, h);
  for (let i = 3; i < img.data.length; i += 4) img.data[i] = alpha[i - 3];
  ctx.putImageData(img, 0, 0);
  m.width = m.height = 0;
  if (!fill) return c;

  const out = canvas(w, h);
  const octx = out.getContext("2d")!;
  octx.fillStyle = fill;
  octx.fillRect(0, 0, w, h);
  octx.drawImage(c, 0, 0);
  c.width = c.height = 0;
  return out;
}
