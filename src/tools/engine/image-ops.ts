/**
 * Image operations on a canvas. Runs inside the image worker (OffscreenCanvas)
 * and falls back to the main thread where OffscreenCanvas is missing.
 * No DOM access beyond canvas, so the same code works in both places.
 */
import { ToolError } from "./errors";
import { MIME_EXT, baseName, encodableType, type ImageMime } from "./files";

export type ImageResult = {
  blob: Blob;
  name: string;
  before?: number;
  note?: string;
  kept?: boolean;
};

export type ImageJob =
  | {
      op: "compress";
      quality: number;
      format: "auto" | "same" | ImageMime;
      maxSide: number;
    }
  | {
      op: "resize";
      mode: "px" | "pct";
      width: number | "";
      height: number | "";
      percent: number;
      keep: boolean;
    }
  | { op: "crop"; ratio: string; position: "center" | "start" | "end" }
  | { op: "convert"; to: ImageMime; quality: number };

type Canvas = OffscreenCanvas | HTMLCanvasElement;

function makeCanvas(w: number, h: number): Canvas {
  const width = Math.max(1, Math.round(w));
  const height = Math.max(1, Math.round(h));
  if (typeof OffscreenCanvas !== "undefined")
    return new OffscreenCanvas(width, height);
  const c = document.createElement("canvas");
  c.width = width;
  c.height = height;
  return c;
}

async function encode(
  canvas: Canvas,
  type: ImageMime,
  quality: number,
): Promise<Blob> {
  if ("convertToBlob" in canvas) return canvas.convertToBlob({ type, quality });
  return new Promise((resolve, reject) =>
    canvas.toBlob(
      (b) => (b ? resolve(b) : reject(new ToolError("unknown"))),
      type,
      quality,
    ),
  );
}

async function decode(file: File): Promise<ImageBitmap> {
  try {
    return await createImageBitmap(file);
  } catch {
    throw new ToolError("unsupportedImage", { name: file.name });
  }
}

/** Draws (a region of) the bitmap into a new canvas and encodes it. */
async function render(
  bmp: ImageBitmap,
  w: number,
  h: number,
  type: ImageMime,
  quality: number,
  src?: { x: number; y: number; w: number; h: number },
) {
  if (w > 16000 || h > 16000) throw new ToolError("tooLarge");
  const canvas = makeCanvas(w, h);
  const ctx = canvas.getContext("2d") as
    CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D;
  if (type === "image/jpeg") {
    ctx.fillStyle = "#fff"; // JPEG has no transparency
    ctx.fillRect(0, 0, canvas.width, canvas.height);
  }
  ctx.imageSmoothingQuality = "high";
  if (src)
    ctx.drawImage(
      bmp,
      src.x,
      src.y,
      src.w,
      src.h,
      0,
      0,
      canvas.width,
      canvas.height,
    );
  else ctx.drawImage(bmp, 0, 0, canvas.width, canvas.height);
  return encode(canvas, type, quality);
}

/** Browsers that can't encode a format return PNG instead; name the file by what we got. */
const extFor = (blob: Blob, fallback: ImageMime) =>
  MIME_EXT[blob.type] ?? MIME_EXT[fallback];

export async function runImageJob(
  file: File,
  job: ImageJob,
): Promise<ImageResult> {
  const bmp = await decode(file);
  const W = bmp.width;
  const H = bmp.height;
  try {
    switch (job.op) {
      case "compress": {
        let w = W;
        let h = H;
        if (job.maxSide && Math.max(W, H) > job.maxSide) {
          const s = job.maxSide / Math.max(W, H);
          w = W * s;
          h = H * s;
        }
        const type: ImageMime =
          job.format === "auto"
            ? file.type === "image/png"
              ? "image/webp"
              : encodableType(file)
            : job.format === "same"
              ? encodableType(file)
              : job.format;
        const blob = await render(bmp, w, h, type, job.quality / 100);
        // Never hand back something bigger than the original unless the user asked for a new format or size
        if (
          blob.size >= file.size &&
          !job.maxSide &&
          (job.format === "auto" || job.format === "same")
        ) {
          return { blob: file, name: file.name, before: file.size, kept: true };
        }
        return {
          blob,
          name: `${baseName(file.name)}-min.${extFor(blob, type)}`,
          before: file.size,
        };
      }
      case "resize": {
        let w: number;
        let h: number;
        if (job.mode === "pct") {
          const p = Math.max(1, job.percent || 100) / 100;
          w = W * p;
          h = H * p;
        } else {
          w = Number(job.width) || 0;
          h = Number(job.height) || 0;
          if (!w && !h) throw new ToolError("needSize");
          if (job.keep || !w || !h) {
            if (w) h = (H * w) / W;
            else w = (W * h) / H;
          }
        }
        const type = encodableType(file);
        const blob = await render(bmp, w, h, type, 0.92);
        return {
          blob,
          name: `${baseName(file.name)}-${Math.round(w)}x${Math.round(h)}.${extFor(blob, type)}`,
          note: `${W}×${H} → ${Math.round(w)}×${Math.round(h)}`,
        };
      }
      case "crop": {
        const [rw, rh] = job.ratio.split(":").map(Number);
        let cw = W;
        let ch = (W * rh) / rw;
        if (ch > H) {
          ch = H;
          cw = (H * rw) / rh;
        }
        const k =
          job.position === "center" ? 0.5 : job.position === "start" ? 0 : 1;
        const type = encodableType(file);
        const blob = await render(bmp, cw, ch, type, 0.92, {
          x: (W - cw) * 0.5,
          y: (H - ch) * k,
          w: cw,
          h: ch,
        });
        return {
          blob,
          name: `${baseName(file.name)}-${rw}x${rh}.${extFor(blob, type)}`,
        };
      }
      case "convert": {
        const blob = await render(bmp, W, H, job.to, job.quality / 100);
        return {
          blob,
          name: `${baseName(file.name)}.${extFor(blob, job.to)}`,
          before: file.size,
        };
      }
    }
  } finally {
    bmp.close();
  }
}
