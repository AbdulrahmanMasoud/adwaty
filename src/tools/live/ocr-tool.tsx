"use client";

import { useMemo, useState } from "react";
import { Choice } from "@/components/ui/choice";
import { TextArea } from "@/components/ui/fields";
import { FileTool } from "@/components/tools/file-tool";
import { useTool } from "@/components/tools/tool-context";
import { intlLocale } from "@/i18n/format";
import { ToolError, type ToolErrorCode } from "@/tools/engine/errors";
import { baseName, isImage } from "@/tools/engine/files";
import { canvas, decode, toBlob } from "@/tools/engine/image-edit";
import {
  OCR_BCP47,
  OCR_LANGS,
  OCR_MAX_BYTES,
  ocrScale,
  type OcrLang,
} from "@/tools/engine/ocr";
import { CopyButton, Panel } from "./shared";

/** Server error codes → messages the tool already knows how to show. */
const SERVER_ERRORS: Record<string, ToolErrorCode> = {
  rate_limited: "rateLimited",
  busy: "serverBusy",
  timeout: "serverTimeout",
  too_big: "tooLarge",
  too_many_pixels: "tooLarge",
};

/**
 * Decode in the browser (so any format the browser opens works), fit the
 * size Tesseract reads best, flatten to greyscale JPEG and upload that.
 */
async function prepare(file: File) {
  const bmp = await decode(file);
  try {
    const k = ocrScale(bmp.width, bmp.height);
    const c = canvas(bmp.width * k, bmp.height * k);
    const ctx = c.getContext("2d")!;
    ctx.fillStyle = "#fff"; // transparent PNGs: text on white, not black
    ctx.fillRect(0, 0, c.width, c.height);
    ctx.filter = "grayscale(1)";
    ctx.imageSmoothingQuality = "high";
    ctx.drawImage(bmp, 0, 0, c.width, c.height);
    const blob = await toBlob(c, "image/jpeg", 0.9);
    if (blob.size > OCR_MAX_BYTES) throw new ToolError("tooLarge");
    return blob;
  } finally {
    bmp.close();
  }
}

async function recognise(file: File, lang: string, layout: string) {
  const form = new FormData();
  form.set("file", await prepare(file), "image.jpg");
  form.set("lang", lang);
  form.set("layout", layout);
  let res: Response;
  try {
    res = await fetch("/api/tools/ocr", { method: "POST", body: form });
  } catch {
    throw new ToolError("serverDown");
  }
  const json = (await res.json().catch(() => ({}))) as {
    text?: string;
    error?: string;
  };
  if (!res.ok)
    throw new ToolError(SERVER_ERRORS[json.error ?? ""] ?? "serverDown");
  return json.text ?? "";
}

export function OcrTool() {
  const { t, locale } = useTool();
  const o = t.ocr;
  const [lang, setLang] = useState<string>(locale === "ar" ? "ara+eng" : "eng");
  const [layout, setLayout] = useState<"auto" | "block">("auto");
  const [text, setText] = useState<string | null>(null);

  const langOptions = useMemo(() => {
    const names = new Intl.DisplayNames([intlLocale(locale)], {
      type: "language",
    });
    const name = (l: OcrLang) => names.of(OCR_BCP47[l]) ?? l;
    return [
      { value: "ara+eng", label: `${name("ara")} + ${name("eng")}` },
      ...OCR_LANGS.map((l) => ({ value: l as string, label: name(l) })),
    ];
  }, [locale]);

  return (
    <FileTool
      kind="image"
      accept={isImage}
      acceptAttr="image/*"
      multiple={false}
      onFilesChange={() => setText(null)}
      run={async ([f]) => {
        const out = await recognise(f, lang, layout);
        if (!out.trim()) throw new ToolError("noText");
        setText(out);
        return [
          {
            blob: new Blob(["﻿", out], {
              type: "text/plain;charset=utf-8",
            }),
            name: `${baseName(f.name)}.txt`,
          },
        ];
      }}
      options={
        <>
          <Choice
            label={o.lang}
            value={lang}
            options={langOptions}
            onChange={(v) => (setLang(v), setText(null))}
          />
          <Choice
            label={o.layout}
            value={layout}
            options={[
              { value: "auto", label: o.layoutAuto },
              { value: "block", label: o.layoutBlock },
            ]}
            onChange={(v) => (setLayout(v), setText(null))}
          />
          <p className="text-sm leading-6 text-stone-500">{o.hint}</p>
        </>
      }
      preview={
        text !== null && (
          <Panel>
            <>
              <TextArea
                aria-label={o.result}
                rows={14}
                dir="auto"
                value={text}
                onChange={(e) => setText(e.target.value)}
              />
              <p className="text-sm text-stone-500">{o.review}</p>
              <CopyButton text={text} />
            </>
          </Panel>
        )
      }
    />
  );
}
