"use client";

import { useState } from "react";
import { Segmented } from "@/components/ui/choice";
import { RangeField } from "@/components/ui/fields";
import { FileTool } from "@/components/tools/file-tool";
import { useTool } from "@/components/tools/tool-context";
import { fill, formatNumber } from "@/i18n/format";
import { ToolError } from "@/tools/engine/errors";
import { baseName } from "@/tools/engine/files";
import { zipFiles } from "@/tools/engine/pdf-read";

const isHeicName = (f: File) =>
  /^image\/hei[cf]/.test(f.type) || /\.(heic|heif)$/i.test(f.name);

export function HeicToJpg() {
  const { t, locale } = useTool();
  const h = t.heicToJpg;
  const [format, setFormat] = useState<"image/jpeg" | "image/png">(
    "image/jpeg",
  );
  const [quality, setQuality] = useState(90);
  return (
    <FileTool
      kind="image"
      accept={isHeicName}
      acceptAttr=".heic,.heif,image/heic,image/heif"
      multiple
      run={async (files) => {
        // the decoder (libheif in WebAssembly) loads only when needed
        const { heicTo } = await import("heic-to/next");
        const ext = format === "image/png" ? "png" : "jpg";
        const list = [];
        const used = new Set<string>();
        for (const f of files) {
          let blob: Blob;
          try {
            blob = await heicTo({
              blob: f,
              type: format,
              quality: quality / 100,
            });
          } catch {
            throw new ToolError("unsupportedImage", { name: f.name });
          }
          // two photos can share a name (IMG_0001 from different folders)
          let name = `${baseName(f.name)}.${ext}`;
          for (let k = 2; used.has(name); k++)
            name = `${baseName(f.name)}-${k}.${ext}`;
          used.add(name);
          list.push({
            blob,
            name,
            before: f.size,
          });
        }
        if (list.length < 2) return list;
        const zip = await zipFiles(list, "photos.zip");
        return [
          {
            ...zip,
            note: fill(h.all, { n: formatNumber(locale, list.length) }),
          },
          ...list,
        ];
      }}
      options={
        <>
          <Segmented
            label={h.format}
            value={format}
            onChange={setFormat}
            options={[
              { value: "image/jpeg", label: "JPG" },
              { value: "image/png", label: "PNG" },
            ]}
          />
          {format === "image/jpeg" && (
            <RangeField
              label={h.quality}
              value={quality}
              onChange={setQuality}
              min={50}
              max={100}
              unit="%"
            />
          )}
          <p className="text-sm text-stone-500">{h.hint}</p>
        </>
      }
    />
  );
}
