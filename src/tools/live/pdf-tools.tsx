"use client";

import { useCallback, useState } from "react";
import { Choice } from "@/components/ui/choice";
import { TextField } from "@/components/ui/fields";
import { FileTool } from "@/components/tools/file-tool";
import { useTool } from "@/components/tools/tool-context";
import { fill, formatNumber } from "@/i18n/format";
import { isImage, isPdf } from "@/tools/engine/files";
import {
  imagesToPdf,
  mergePdfs,
  pageCount,
  splitPdf,
} from "@/tools/engine/pdf-ops";

const PDF_ACCEPT = "application/pdf,.pdf";

export function MergePdf() {
  const { t, locale } = useTool();
  return (
    <FileTool
      kind="pdf"
      accept={isPdf}
      acceptAttr={PDF_ACCEPT}
      multiple
      orderable
      min={2}
      run={async (files) => {
        const r = await mergePdfs(files);
        return [
          {
            ...r,
            note: fill(t.common.fromFiles, {
              p: formatNumber(locale, r.pages),
              f: formatNumber(locale, files.length),
            }),
          },
        ];
      }}
    />
  );
}

export function SplitPdf() {
  const { t, locale } = useTool();
  const [ranges, setRanges] = useState("");
  const [mode, setMode] = useState<"one" | "each">("one");
  const [info, setInfo] = useState("");

  // Show the page count and pre-fill a sensible range when a file is added
  const onFiles = useCallback(
    async (files: File[]) => {
      if (!files[0]) return setInfo("");
      try {
        const n = await pageCount(files[0]);
        setInfo(fill(t.split.pageCount, { n: formatNumber(locale, n) }));
        setRanges(
          (r) =>
            r ||
            (n > 1
              ? `1-${Math.ceil(n / 2)}, ${Math.ceil(n / 2) + 1}-${n}`
              : "1"),
        );
      } catch {
        setInfo(t.split.unreadable);
      }
    },
    [t, locale],
  );

  return (
    <FileTool
      kind="pdf"
      accept={isPdf}
      acceptAttr={PDF_ACCEPT}
      multiple={false}
      onFilesChange={onFiles}
      run={async (files) =>
        (await splitPdf(files[0], ranges, mode)).map((r) => ({
          ...r,
          note: fill(t.common.pages, { n: formatNumber(locale, r.pages) }),
        }))
      }
      options={
        <>
          <TextField
            label={t.split.ranges}
            dir="ltr"
            value={ranges}
            placeholder={t.split.rangesHint}
            onChange={(e) => setRanges(e.target.value)}
          />
          <Choice
            label={t.split.mode}
            value={mode}
            onChange={setMode}
            options={[
              { value: "one", label: t.split.one },
              { value: "each", label: t.split.each },
            ]}
          />
          {info && <p className="text-sm text-stone-500">{info}</p>}
        </>
      }
    />
  );
}

export function ImagesToPdf() {
  const { t, locale } = useTool();
  const [page, setPage] = useState<"a4" | "fit">("a4");
  return (
    <FileTool
      kind="image"
      accept={isImage}
      acceptAttr="image/*"
      multiple
      orderable
      run={async (files) => {
        const r = await imagesToPdf(files, page);
        return [
          {
            ...r,
            note: fill(t.common.pages, { n: formatNumber(locale, r.pages) }),
          },
        ];
      }}
      options={
        <Choice
          label={t.imagesToPdf.page}
          value={page}
          onChange={setPage}
          options={[
            { value: "a4", label: t.imagesToPdf.a4 },
            { value: "fit", label: t.imagesToPdf.fit },
          ]}
        />
      }
    />
  );
}
