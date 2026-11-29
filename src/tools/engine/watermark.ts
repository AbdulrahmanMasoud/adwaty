"use client";

import { ToolError } from "./errors";
import { MIME_EXT, baseName, encodableType } from "./files";
import type { ImageResult } from "./image-ops";

export type WatermarkOptions = {
  text: string;
  position: "corner" | "center" | "tile";
  opacity: number;
  color: string;
  rtl: boolean;
};

/**
 * Runs on the main thread: drawing text needs the page's web fonts
 * (Cairo for Arabic), which a worker can't see.
 */
export async function watermarkImage(
  file: File,
  o: WatermarkOptions,
): Promise<ImageResult> {
  if (!o.text.trim()) throw new ToolError("needText");
  let bmp: ImageBitmap;
  try {
    bmp = await createImageBitmap(file);
  } catch {
    throw new ToolError("unsupportedImage", { name: file.name });
  }
  const W = bmp.width;
  const H = bmp.height;
  const canvas = document.createElement("canvas");
  canvas.width = W;
  canvas.height = H;
  const x = canvas.getContext("2d")!;
  x.drawImage(bmp, 0, 0);
  bmp.close();

  const family =
    getComputedStyle(document.body).getPropertyValue("--font-display-face") ||
    "sans-serif";
  const size = Math.max(
    14,
    Math.round(Math.min(W, H) * (o.position === "center" ? 0.09 : 0.045)),
  );
  try {
    await document.fonts.load(`700 ${size}px ${family}`);
  } catch {
    /* fall back to the default font */
  }
  x.font = `700 ${size}px ${family}, Tahoma, sans-serif`;
  x.globalAlpha = o.opacity / 100;
  x.fillStyle = o.color;
  x.shadowColor = "rgba(0,0,0,.35)";
  x.shadowBlur = size / 6;
  x.direction = o.rtl ? "rtl" : "ltr";

  if (o.position === "tile") {
    x.textAlign = "center";
    x.save();
    x.translate(W / 2, H / 2);
    x.rotate(-Math.PI / 7);
    const step = x.measureText(o.text).width + size * 3;
    for (let yy = -H; yy < H; yy += size * 4)
      for (let xx = -W; xx < W; xx += step) x.fillText(o.text, xx, yy);
    x.restore();
  } else if (o.position === "center") {
    x.textAlign = "center";
    x.textBaseline = "middle";
    x.fillText(o.text, W / 2, H / 2);
  } else {
    // Bottom corner on the reading-end side
    x.textAlign = o.rtl ? "left" : "right";
    x.textBaseline = "bottom";
    x.fillText(o.text, o.rtl ? size : W - size, H - size * 0.8);
  }

  const type = encodableType(file);
  const blob = await new Promise<Blob>((res, rej) =>
    canvas.toBlob(
      (b) => (b ? res(b) : rej(new ToolError("unknown"))),
      type,
      0.92,
    ),
  );
  return {
    blob,
    name: `${baseName(file.name)}-watermark.${MIME_EXT[blob.type] ?? "png"}`,
  };
}
