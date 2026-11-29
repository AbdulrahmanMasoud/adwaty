"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { FileUp, Printer } from "lucide-react";
import { Choice, Segmented } from "@/components/ui/choice";
import { TextArea } from "@/components/ui/fields";
import { useToast } from "@/components/ui/toast";
import { useTool } from "@/components/tools/tool-context";
import {
  pageHtml,
  printFrame,
  sanitize,
  textToHtml,
  type PrintOpts,
} from "@/tools/engine/print-doc";
import { btn, Num } from "./shared";

type Strings = {
  input: string;
  load: string;
  paper: string;
  font: string;
  fonts: { sans: string; serif: string; mono: string };
  size: string;
  margin: string;
  preview: string;
  save: string;
  saveHint: string;
  empty: string;
};

function DocMaker({
  s,
  initial,
  accept,
  toHtml,
  title,
}: {
  s: Strings;
  initial: string;
  accept: string;
  toHtml: (text: string) => Promise<string> | string;
  title: string;
}) {
  const { t } = useTool();
  const toast = useToast();
  const [text, setText] = useState(initial);
  const [paper, setPaper] = useState<PrintOpts["paper"]>("A4");
  const [font, setFont] = useState<PrintOpts["font"]>("sans");
  const [fontPt, setFontPt] = useState<number | "">(12);
  const [margin, setMargin] = useState<number | "">(18);
  const [body, setBody] = useState("");
  const frame = useRef<HTMLIFrameElement>(null);

  useEffect(() => {
    let cancelled = false;
    const id = setTimeout(async () => {
      const html = sanitize(await toHtml(text));
      if (!cancelled) setBody(html);
    }, 200);
    return () => {
      cancelled = true;
      clearTimeout(id);
    };
  }, [text, toHtml]);

  const doc = useMemo(
    () =>
      pageHtml(body, {
        paper,
        font,
        fontPt: fontPt === "" ? 12 : fontPt,
        marginMm: margin === "" ? 18 : margin,
        title,
      }),
    [body, paper, font, fontPt, margin, title],
  );

  return (
    <div className="mt-8 grid grid-cols-1 items-start gap-5 lg:grid-cols-[minmax(0,1fr)_320px]">
      <div className="min-w-0 space-y-4">
        <TextArea
          label={s.input}
          dir="auto"
          rows={12}
          value={text}
          onChange={(e) => setText(e.target.value)}
        />
        <label className={btn() + " cursor-pointer"}>
          <FileUp className="size-4" aria-hidden="true" /> {s.load}
          <input
            type="file"
            accept={accept}
            className="sr-only"
            onChange={async (e) => {
              const f = e.target.files?.[0];
              if (f) setText(await f.text());
              e.target.value = "";
            }}
          />
        </label>
        <div>
          <p className="fld-label">{s.preview}</p>
          <iframe
            ref={frame}
            title={s.preview}
            sandbox="allow-same-origin allow-modals"
            srcDoc={doc}
            className="h-[32rem] w-full rounded-2xl border border-stone-200 bg-white"
          />
        </div>
      </div>
      <aside className="space-y-4 rounded-3xl border border-stone-200 bg-white p-5 lg:sticky lg:top-20">
        <p className="font-display text-lg font-bold">{t.common.options}</p>
        <Segmented
          label={s.paper}
          value={paper}
          onChange={setPaper}
          options={[
            { value: "A4", label: "A4" },
            { value: "A5", label: "A5" },
            { value: "letter", label: "Letter" },
          ]}
        />
        <Choice
          label={s.font}
          value={font}
          onChange={setFont}
          options={[
            { value: "sans", label: s.fonts.sans },
            { value: "serif", label: s.fonts.serif },
            { value: "mono", label: s.fonts.mono },
          ]}
        />
        <Num
          label={s.size}
          value={fontPt}
          onChange={setFontPt}
          min={8}
          max={28}
          unit="pt"
        />
        <Num
          label={s.margin}
          value={margin}
          onChange={setMargin}
          min={0}
          max={40}
          unit="mm"
        />
        <button
          type="button"
          className="inline-flex h-14 w-full items-center justify-center gap-2 rounded-2xl bg-coral text-lg font-bold text-white transition hover:brightness-105 disabled:opacity-40"
          disabled={!text.trim()}
          onClick={() => {
            if (!frame.current || !printFrame(frame.current))
              toast({ kind: "error", title: t.errors.unknown });
          }}
        >
          <Printer className="size-5" aria-hidden="true" /> {s.save}
        </button>
        <p className="text-sm text-stone-500">{s.saveHint}</p>
      </aside>
    </div>
  );
}

export function TextToPdf() {
  const { t } = useTool();
  const s = t.textToPdf;
  return (
    <DocMaker
      s={s}
      initial={s.sample}
      accept=".txt,text/plain"
      toHtml={textToHtml}
      title={s.docTitle}
    />
  );
}

const markdown = async (src: string) => {
  const { marked } = await import("marked");
  return marked.parse(src, { gfm: true, breaks: true, async: false }) as string;
};

export function MarkdownToPdf() {
  const { t } = useTool();
  const s = t.markdownToPdf;
  return (
    <DocMaker
      s={s}
      initial={s.sample}
      accept=".md,.markdown,text/markdown,text/plain"
      toHtml={markdown}
      title={s.docTitle}
    />
  );
}
