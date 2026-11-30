"use client";

import { FileTool } from "@/components/tools/file-tool";
import { useTool } from "@/components/tools/tool-context";
import { fill } from "@/i18n/format";
import { baseName } from "@/tools/engine/files";
import {
  extOf,
  OFFICE_EXTS,
  OFFICE_MAX_BYTES,
  type OfficeKind,
} from "@/tools/engine/office";
import { ToolError } from "@/tools/engine/errors";
import { postTool } from "@/tools/engine/server-tool";

function OfficeToPdf({ kind }: { kind: OfficeKind }) {
  const { t, locale } = useTool();
  const o = t.officeToPdf;
  const exts: readonly string[] = OFFICE_EXTS[kind];
  return (
    <FileTool
      kind={kind === "excel" ? "data" : "pdf"}
      accept={(f) => exts.includes(extOf(f.name))}
      acceptAttr={exts.map((e) => `.${e}`).join(",")}
      multiple={false}
      run={async ([f]) => {
        if (f.size > OFFICE_MAX_BYTES) throw new ToolError("fileTooBig");
        const form = new FormData();
        form.set("file", f, f.name);
        const res = await postTool("/api/tools/office-to-pdf", form);
        return [
          {
            blob: await res.blob(),
            name: `${baseName(f.name)}.pdf`,
            before: f.size,
          },
        ];
      }}
      options={
        <>
          <p className="text-sm font-bold text-stone-700">
            {fill(o.formats, {
              list: exts
                .map((e) => e.toUpperCase())
                .join(locale === "ar" ? "، " : ", "),
            })}
          </p>
          <p className="text-sm leading-6 text-stone-500">{o.hint}</p>
        </>
      }
    />
  );
}

export const WordToPdf = () => <OfficeToPdf kind="word" />;
export const ExcelToPdf = () => <OfficeToPdf kind="excel" />;
export const PptToPdf = () => <OfficeToPdf kind="ppt" />;
