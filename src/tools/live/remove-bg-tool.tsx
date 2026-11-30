"use client";

import { useRef, useState } from "react";
import { Choice } from "@/components/ui/choice";
import { ColorField } from "@/components/ui/fields";
import { FileTool } from "@/components/tools/file-tool";
import { useTool } from "@/components/tools/tool-context";
import { baseName, isImage } from "@/tools/engine/files";
import { canvas, decode, toBlob } from "@/tools/engine/image-edit";
import { BG_MAX_BYTES, bgScale } from "@/tools/engine/remove-bg";
import { ToolError } from "@/tools/engine/errors";
import { postTool } from "@/tools/engine/server-tool";
import { Stage, useBitmap, useFirstFile } from "./image-stage";

type Bg = "none" | "white" | "color";
const PREVIEW = 900;

/** Sends a ≤1024 px copy and gets back a greyscale mask of that size. */
async function fetchMask(bmp: ImageBitmap) {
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
function cutout(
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

export function RemoveBg() {
  const { t } = useTool();
  const r = t.removeBg;
  const [file, onFilesChange] = useFirstFile();
  const bmp = useBitmap(file);
  const [bg, setBg] = useState<Bg>("none");
  const [color, setColor] = useState("#2563eb");
  // the mask belongs to the file it was made for; a new file needs a new one
  const [mask, setMask] = useState<{ file: File; bmp: ImageBitmap } | null>(
    null,
  );
  const current = mask && mask.file === file ? mask.bmp : null;
  const busy = useRef(false);
  const fill = bg === "none" ? null : bg === "white" ? "#ffffff" : color;

  return (
    <FileTool
      kind="image"
      accept={isImage}
      acceptAttr="image/*"
      multiple={false}
      onFilesChange={onFilesChange}
      run={async ([f]) => {
        if (busy.current) throw new ToolError("serverBusy");
        busy.current = true;
        let src: ImageBitmap | null = null;
        try {
          src = await decode(f);
          let m = mask?.file === f ? mask.bmp : null;
          if (!m) {
            m = await fetchMask(src);
            mask?.bmp.close();
            setMask({ file: f, bmp: m });
          }
          const out = cutout(src, m, fill);
          const type = fill ? "image/jpeg" : "image/png";
          const blob = await toBlob(out, type, 0.92);
          out.width = out.height = 0;
          return [
            {
              blob,
              name: `${baseName(f.name)}-${fill ? "bg" : "no-bg"}.${fill ? "jpg" : "png"}`,
            },
          ];
        } finally {
          src?.close();
          busy.current = false;
        }
      }}
      options={
        <>
          <Choice
            label={r.background}
            value={bg}
            options={[
              { value: "none", label: r.transparent },
              { value: "white", label: r.white },
              { value: "color", label: r.color },
            ]}
            onChange={setBg}
          />
          {bg === "color" && (
            <ColorField label={r.pick} value={color} onChange={setColor} />
          )}
          <p className="text-sm leading-6 text-stone-500">{r.hint}</p>
        </>
      }
      preview={
        bmp &&
        current && (
          <Stage
            checker={!fill}
            deps={[bmp, current, fill]}
            draw={() =>
              cutout(
                bmp,
                current,
                fill,
                Math.min(1, PREVIEW / Math.max(bmp.width, bmp.height)),
              )
            }
          />
        )
      }
    />
  );
}
