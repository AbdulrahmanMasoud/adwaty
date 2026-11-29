"use client";

import { useRef, useState, type DragEvent } from "react";
import { useRouter } from "next/navigation";
import { Plus } from "lucide-react";
import type { Locale } from "@/i18n/locales";
import { fill, formatNumber } from "@/i18n/format";
import { cn } from "@/lib/cn";
import { formatBytes, isImage, isPdf } from "@/tools/engine/files";
import { handOff } from "@/tools/engine/handoff";
import { ToolIcon, type ToolIconName } from "@/tools/icons";
import { StatusIcon, UploadAnim } from "@/components/ui/animated-icons";
import { SUGGEST, type FileKind } from "@/tools/suggest";

type Kind = FileKind;

const KIND_STYLE: Record<Kind, [string, ToolIconName]> = {
  pdf: ["bg-red-500", "FileText"],
  image: ["bg-teal-500", "Image"],
  video: ["bg-pink-500", "Video"],
  audio: ["bg-pink-500", "Music"],
  doc: ["bg-amber-400", "FileType"],
};

function kindOf(f: File): Kind {
  if (isPdf(f)) return "pdf";
  if (isImage(f)) return "image";
  if (f.type.startsWith("video/")) return "video";
  if (f.type.startsWith("audio/")) return "audio";
  return "doc";
}

type ToolInfo = { name: string; icon: ToolIconName; soon: boolean };

export function SmartDropzone({
  locale,
  tools,
  labels,
}: {
  locale: Locale;
  tools: Record<string, ToolInfo>;
  labels: {
    chooseFile: string;
    dropHint: string;
    whatNext: string;
    multi: string;
    soon: string;
  };
}) {
  const router = useRouter();
  const [files, setFiles] = useState<File[]>([]);
  const [drag, setDrag] = useState(false);
  const input = useRef<HTMLInputElement>(null);

  const kind = files[0] ? kindOf(files[0]) : null;
  let ids = kind ? SUGGEST[kind] : [];
  // A single PDF can't be merged: lead with splitting instead
  if (kind === "pdf" && files.length < 2)
    ids = ["split-pdf", "merge-pdf", ...ids.slice(2)];

  function choose(id: string) {
    handOff(files);
    router.push(`/${locale}/${id}`);
  }

  function onDrop(e: DragEvent) {
    e.preventDefault();
    setDrag(false);
    if (e.dataTransfer.files.length) setFiles([...e.dataTransfer.files]);
  }

  return (
    <div
      onDragEnter={(e) => (e.preventDefault(), setDrag(true))}
      onDragOver={(e) => e.preventDefault()}
      onDragLeave={() => setDrag(false)}
      onDrop={onDrop}
      data-drag={drag}
      className={cn(
        "dropzone mt-10 rounded-[2rem] border-[3px] border-dashed bg-white p-8 shadow-[0_20px_60px_-20px_rgba(28,25,23,0.15)] transition sm:p-14",
        drag
          ? "border-coral bg-orange-50"
          : "border-stone-300 hover:border-coral",
      )}
    >
      <input
        ref={input}
        type="file"
        multiple
        className="sr-only"
        aria-label={labels.chooseFile}
        onChange={(e) => {
          if (e.target.files?.length) setFiles([...e.target.files]);
          e.target.value = "";
        }}
      />

      {!kind ? (
        <button
          type="button"
          onClick={() => input.current?.click()}
          className="block w-full"
        >
          <span className="mx-auto grid size-20 place-items-center rounded-3xl bg-coral-soft text-coral">
            <UploadAnim />
          </span>
          <span className="mt-6 inline-flex h-14 items-center gap-2 rounded-full bg-coral px-8 text-lg font-bold text-white shadow-lg shadow-coral/30">
            <Plus className="size-5" aria-hidden="true" /> {labels.chooseFile}
          </span>
          <span className="mt-3 block text-stone-500">{labels.dropHint}</span>
        </button>
      ) : (
        <div className="rise mx-auto max-w-xl text-start">
          <div className="flex items-center gap-4 rounded-2xl border border-stone-200 bg-stone-50 p-4">
            <span
              className={cn(
                "grid size-12 shrink-0 place-items-center rounded-xl text-white",
                KIND_STYLE[kind][0],
              )}
            >
              <ToolIcon name={KIND_STYLE[kind][1]} className="size-6" />
            </span>
            <div className="min-w-0 flex-1">
              <p dir="ltr" className="truncate text-start font-bold">
                {files.length > 1
                  ? fill(labels.multi, {
                      n: formatNumber(locale, files.length),
                      name: files[0].name,
                    })
                  : files[0].name}
              </p>
              <p className="text-sm text-stone-500">
                <bdi dir="ltr">
                  {formatBytes(files.reduce((a, f) => a + f.size, 0))}
                </bdi>
              </p>
            </div>
            <span className="text-teal-600">
              <StatusIcon kind="success" className="size-6!" />
            </span>
          </div>
          <p className="mt-5 font-bold">{labels.whatNext}</p>
          <div className="mt-3 flex flex-wrap gap-2">
            {ids.map((id, i) => {
              const tool = tools[id];
              if (!tool) return null;
              return (
                <button
                  key={id}
                  type="button"
                  onClick={() => choose(id)}
                  className={cn(
                    "inline-flex h-11 items-center gap-2 rounded-full px-4 font-bold transition",
                    i === 0
                      ? "bg-coral text-white"
                      : "border-2 border-stone-200 bg-white hover:border-ink",
                  )}
                >
                  <ToolIcon name={tool.icon} className="size-4" />
                  {tool.name}
                  {tool.soon && (
                    <span className="rounded-full bg-stone-100 px-2 text-[10px] text-stone-500">
                      {labels.soon}
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
