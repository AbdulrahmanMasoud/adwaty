"use client";

import {
  useEffect,
  useMemo,
  useRef,
  useState,
  type DragEvent,
  type ReactNode,
} from "react";
import {
  ChevronDown,
  ChevronUp,
  Download,
  FileArchive,
  FileText,
  Image as ImageIcon,
  Music,
  Sheet,
  Film,
  Plus,
  X,
} from "lucide-react";
import { fill, formatNumber } from "@/i18n/format";
import { cn } from "@/lib/cn";
import { toToolError } from "@/tools/engine/errors";
import { formatBytes, saveFile } from "@/tools/engine/files";
import { takeHandOff } from "@/tools/engine/handoff";
import type { ImageResult } from "@/tools/engine/image-ops";
import {
  ProcessAnim,
  StatusIcon,
  UploadAnim,
} from "@/components/ui/animated-icons";
import { AlertBox, useToast } from "@/components/ui/toast";
import { errorMessage, useTool } from "./tool-context";

export type FileResult = ImageResult;

type Props = {
  accept: (f: File) => boolean;
  acceptAttr: string;
  multiple: boolean;
  orderable?: boolean;
  min?: number;
  kind: "image" | "pdf" | "audio" | "data" | "video";
  /** 0–1 while running, for long jobs; omit for the indeterminate bar */
  progress?: number | null;
  options?: ReactNode;
  /** shown under the file list once there are files, e.g. a page preview */
  preview?: ReactNode;
  onFilesChange?: (files: File[]) => void;
  run: (files: File[]) => Promise<FileResult[]>;
};

/** Thumbnail for an image file or blob, with its object URL cleaned up. */
function Thumb({ blob, kind }: { blob: Blob; kind: Props["kind"] }) {
  const url = useMemo(
    () => (blob.type.startsWith("image/") ? URL.createObjectURL(blob) : null),
    [blob],
  );
  useEffect(() => () => void (url && URL.revokeObjectURL(url)), [url]);
  if (url) {
    // eslint-disable-next-line @next/next/no-img-element -- local object URL preview
    return <img src={url} alt="" className="size-full object-cover" />;
  }
  if (blob.type.startsWith("audio/") || kind === "audio")
    return <Music className="size-5" />;
  if (blob.type.startsWith("video/") || kind === "video")
    return <Film className="size-5" />;
  if (blob.type === "application/zip")
    return <FileArchive className="size-5" />;
  if (kind === "data") return <Sheet className="size-5" />;
  return kind === "pdf" || blob.type === "application/pdf" ? (
    <FileText className="size-5" />
  ) : (
    <ImageIcon className="size-5" />
  );
}

export function FileTool({
  accept,
  acceptAttr,
  multiple,
  orderable,
  min = 1,
  kind,
  options,
  preview,
  onFilesChange,
  run,
  progress,
}: Props) {
  const { t, locale } = useTool();
  const toast = useToast();
  const [files, setFiles] = useState<File[]>([]);
  const [results, setResults] = useState<FileResult[] | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [drag, setDrag] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  const out = useRef<HTMLDivElement>(null);
  const n = (v: number) => formatNumber(locale, v);
  const soft = {
    pdf: "bg-red-50 text-red-500",
    image: "bg-teal-50 text-teal-600",
    audio: "bg-violet-50 text-violet-600",
    data: "bg-emerald-50 text-emerald-700",
    video: "bg-sky-50 text-sky-600",
  }[kind];

  const update = (next: File[]) => {
    setFiles(next);
    setResults(null);
    setError(null);
    onFilesChange?.(next);
  };

  function add(list: FileList | File[]) {
    const all = [...list];
    const good = all.filter(accept);
    if (good.length < all.length)
      toast({
        kind: "warn",
        title: t.common.skipped,
        message: t.common.skippedMsg,
      });
    if (!good.length) return;
    update(multiple ? [...files, ...good] : good.slice(0, 1));
  }

  // Files chosen on the home page arrive here
  const handled = useRef(false);
  useEffect(() => {
    if (handled.current) return;
    handled.current = true;
    const handed = takeHandOff(accept);
    if (handed.length) {
      const next = multiple ? handed : handed.slice(0, 1);
      // Files live in a module-level store outside React; read them once on mount
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setFiles(next);
      onFilesChange?.(next);
    }
  }, [accept, multiple, onFilesChange]);

  const move = (i: number, d: -1 | 1) => {
    const next = [...files];
    [next[i], next[i + d]] = [next[i + d], next[i]];
    update(next);
  };

  async function start() {
    setBusy(true);
    setError(null);
    setResults(null);
    try {
      const res = await run(files);
      setResults(res);
      toast({
        kind: "success",
        title: t.common.doneTitle,
        message:
          res.length > 1
            ? fill(t.common.filesReady, { n: n(res.length) })
            : t.common.doneMsg,
      });
      requestAnimationFrame(() =>
        out.current?.scrollIntoView({ behavior: "smooth", block: "nearest" }),
      );
    } catch (e) {
      const msg = errorMessage(t, toToolError(e));
      setError(msg);
      toast({ kind: "error", title: t.common.failTitle, message: msg });
    } finally {
      setBusy(false);
    }
  }

  function onDrop(e: DragEvent) {
    e.preventDefault();
    setDrag(false);
    add(e.dataTransfer.files);
  }

  const before = results?.reduce((a, r) => a + (r.before ?? 0), 0) ?? 0;
  const after = results?.reduce((a, r) => a + r.blob.size, 0) ?? 0;
  const enough = files.length >= min;

  return (
    <div className="mt-8 grid grid-cols-1 items-start gap-5 lg:grid-cols-[minmax(0,1fr)_320px]">
      <div className="min-w-0">
        <label
          data-drag={drag}
          onDragEnter={(e) => (e.preventDefault(), setDrag(true))}
          onDragOver={(e) => e.preventDefault()}
          onDragLeave={() => setDrag(false)}
          onDrop={onDrop}
          className={cn(
            "dropzone block cursor-pointer rounded-[2rem] border-[3px] border-dashed bg-white p-8 text-center transition",
            drag
              ? "border-coral bg-orange-50"
              : "border-stone-300 hover:border-coral",
          )}
        >
          <input
            ref={input}
            type="file"
            className="sr-only"
            accept={acceptAttr}
            multiple={multiple}
            onChange={(e) => {
              if (e.target.files) add(e.target.files);
              e.target.value = "";
            }}
          />
          <span
            className={cn(
              "mx-auto grid size-20 place-items-center rounded-3xl",
              soft,
            )}
          >
            <UploadAnim />
          </span>
          <span className="mt-4 block font-display text-xl font-bold">
            {multiple ? t.common.dropMany : t.common.dropOne}
          </span>
          <span className="mt-4 inline-flex h-12 items-center gap-2 rounded-full bg-coral px-6 font-bold text-white">
            <Plus className="size-5" aria-hidden="true" />
            {multiple ? t.common.chooseMany : t.common.chooseOne}
          </span>
        </label>

        {files.length > 0 && (
          <ul className="mt-4 space-y-2">
            {files.map((f, i) => (
              <li
                key={`${f.name}-${f.size}-${i}`}
                className="rise flex items-center gap-3 rounded-2xl border border-stone-200 bg-white p-3"
                style={{ animationDelay: `${Math.min(i, 8) * 40}ms` }}
              >
                <span
                  className={cn(
                    "grid size-11 shrink-0 place-items-center overflow-hidden rounded-xl",
                    soft,
                  )}
                >
                  <Thumb blob={f} kind={kind} />
                </span>
                <div className="min-w-0 flex-1">
                  <p dir="ltr" className="truncate text-start font-bold">
                    {f.name}
                  </p>
                  <p className="text-sm text-stone-500">
                    <bdi dir="ltr">{formatBytes(f.size)}</bdi>
                  </p>
                </div>
                {orderable && files.length > 1 && (
                  <>
                    <button
                      type="button"
                      aria-label={t.common.moveUp}
                      disabled={i === 0}
                      onClick={() => move(i, -1)}
                      className="grid size-9 place-items-center rounded-full border border-stone-200 disabled:invisible"
                    >
                      <ChevronUp className="size-4" />
                    </button>
                    <button
                      type="button"
                      aria-label={t.common.moveDown}
                      disabled={i === files.length - 1}
                      onClick={() => move(i, 1)}
                      className="grid size-9 place-items-center rounded-full border border-stone-200 disabled:invisible"
                    >
                      <ChevronDown className="size-4" />
                    </button>
                  </>
                )}
                <button
                  type="button"
                  aria-label={t.common.remove}
                  onClick={() => update(files.filter((_, j) => j !== i))}
                  className="grid size-9 place-items-center rounded-full bg-stone-100 transition hover:bg-red-50 hover:text-red-500"
                >
                  <X className="size-4" />
                </button>
              </li>
            ))}
          </ul>
        )}

        {files.length > 0 && preview && <div className="mt-4">{preview}</div>}

        <div ref={out} className="mt-6">
          {busy && (
            <div className="flex items-center gap-4 rounded-[1.75rem] border border-stone-200 bg-white p-5">
              <span className="grid size-16 shrink-0 place-items-center rounded-2xl bg-orange-50">
                <ProcessAnim />
              </span>
              <div className="flex-1">
                <p className="font-display text-lg font-bold">
                  {fill(t.common.processing, { n: n(files.length) })}
                </p>
                <p className="text-sm text-stone-500">
                  {t.common.processingSub}
                </p>
                {progress != null ? (
                  <div className="mt-3 flex items-center gap-3">
                    <div
                      role="progressbar"
                      aria-valuemin={0}
                      aria-valuemax={100}
                      aria-valuenow={Math.round(progress * 100)}
                      className="relative h-2 flex-1 overflow-hidden rounded-full bg-stone-100"
                    >
                      <div
                        className="absolute inset-y-0 start-0 rounded-full bg-coral transition-[width]"
                        style={{ width: `${Math.round(progress * 100)}%` }}
                      />
                    </div>
                    <span className="w-12 text-end text-sm font-bold tabular-nums">
                      {n(Math.round(progress * 100))}
                      {locale === "ar" ? "٪" : "%"}
                    </span>
                  </div>
                ) : (
                  <div className="relative mt-3 h-2 overflow-hidden rounded-full bg-stone-100">
                    <div className="shimmer absolute inset-y-0 w-1/3 rounded-full bg-coral" />
                  </div>
                )}
              </div>
            </div>
          )}

          {results && (
            <div className="rise rounded-[1.75rem] border-2 border-teal-500/40 bg-white p-5">
              <div className="flex items-center gap-3">
                <span className="grid size-12 place-items-center rounded-2xl bg-teal-50 text-teal-600">
                  <StatusIcon kind="success" className="size-6!" />
                </span>
                <div className="flex-1">
                  <p className="font-display text-xl font-bold">
                    {t.common.ready}
                  </p>
                  <p className="text-sm text-stone-500">
                    {fill(t.common.filesReady, { n: n(results.length) })}
                  </p>
                </div>
                {before > 0 && after < before && (
                  <span className="rounded-full bg-teal-50 px-3 py-1 text-sm font-bold text-teal-700">
                    {fill(t.common.saved, {
                      p: n(Math.round((1 - after / before) * 100)),
                    })}
                  </span>
                )}
              </div>
              <ul className="mt-4 space-y-2">
                {results.map((r, i) => (
                  <li
                    key={`${r.name}-${i}`}
                    className="flex items-center gap-3 rounded-2xl bg-stone-50 p-3"
                  >
                    <span className="grid size-12 shrink-0 place-items-center overflow-hidden rounded-xl border border-stone-200 bg-white text-stone-400">
                      <Thumb blob={r.blob} kind={kind} />
                    </span>
                    <div className="min-w-0 flex-1">
                      <p dir="ltr" className="truncate text-start font-bold">
                        {r.name}
                      </p>
                      <p className="text-sm text-stone-500">
                        {r.before ? (
                          <>
                            <span className="line-through">
                              <bdi dir="ltr">{formatBytes(r.before)}</bdi>
                            </span>{" "}
                            →{" "}
                          </>
                        ) : null}
                        <b className="text-ink">
                          <bdi dir="ltr">{formatBytes(r.blob.size)}</bdi>
                        </b>
                        {r.kept && ` · ${t.common.alreadySmall}`}
                        {r.note && ` · ${r.note}`}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        saveFile(r.blob, r.name);
                        toast({
                          kind: "success",
                          title: t.common.downloadStarted,
                          message: r.name,
                        });
                      }}
                      className="inline-flex h-11 items-center gap-2 rounded-full bg-ink px-4 font-bold text-white"
                    >
                      <Download className="size-4" aria-hidden="true" />
                      <span className="hidden sm:inline">
                        {t.common.download}
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
      </div>

      <aside className="space-y-4 rounded-3xl border border-stone-200 bg-white p-5 lg:sticky lg:top-20">
        <p className="font-display text-lg font-bold">{t.common.options}</p>
        <div className="space-y-4">
          {options ?? (
            <p className="text-sm text-stone-500">{t.common.noOptions}</p>
          )}
        </div>
        <button
          type="button"
          disabled={!enough || busy}
          onClick={start}
          className="h-14 w-full rounded-2xl bg-coral text-lg font-bold text-white transition hover:brightness-105 disabled:cursor-not-allowed disabled:opacity-40"
        >
          {!enough && min > 1
            ? fill(t.common.addAtLeast, { n: n(min) })
            : results
              ? t.common.again
              : t.common.start}
        </button>
        {error && (
          <AlertBox kind="error" title={t.common.failTitle} message={error} />
        )}
      </aside>
    </div>
  );
}
