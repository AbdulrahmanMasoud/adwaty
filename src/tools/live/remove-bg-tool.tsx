"use client";

import { useRef, useState } from "react";
import { Choice } from "@/components/ui/choice";
import { ColorField } from "@/components/ui/fields";
import { FileTool } from "@/components/tools/file-tool";
import { useTool } from "@/components/tools/tool-context";
import { baseName, isImage } from "@/tools/engine/files";
import { decode, toBlob } from "@/tools/engine/image-edit";
import { cutout, fetchMask } from "@/tools/engine/cutout";
import { ToolError } from "@/tools/engine/errors";
import { Stage, useBitmap, useFirstFile } from "./image-stage";

type Bg = "none" | "white" | "color";
const PREVIEW = 900;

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
