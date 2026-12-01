"use client";

import { useObjectUrl } from "@/lib/use-object-url";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { Choice } from "@/components/ui/choice";
import { NumberField, RangeField } from "@/components/ui/fields";
import { FileTool } from "@/components/tools/file-tool";
import { useTool } from "@/components/tools/tool-context";
import { fill, formatNumber, intlLocale } from "@/i18n/format";
import type { Locale } from "@/i18n/locales";
import { ToolError } from "@/tools/engine/errors";
import { baseName } from "@/tools/engine/files";
import {
  bitrateForSize,
  convertVideo,
  fitShortSide,
  isVideo,
  QUALITIES,
  videoInfo,
  videoToGif,
  type QualityKey,
  type VideoInfo,
} from "@/tools/engine/video";
import { btn, Panel } from "./shared";

const VIDEO = {
  kind: "video" as const,
  accept: isVideo,
  acceptAttr: "video/*,.mkv",
  multiple: false,
};

function fmtTime(locale: Locale, s: number) {
  const nf = new Intl.NumberFormat(intlLocale(locale), {
    minimumIntegerDigits: 2,
    useGrouping: false,
  });
  const m = Math.floor(s / 60);
  const sec = s - m * 60;
  return `${nf.format(m)}:${nf.format(Math.floor(sec))}.${nf.format(Math.floor((sec % 1) * 10)).slice(-1)}`;
}

/** The chosen file, its duration/size and a preview URL. */
function useVideo() {
  const [file, setFile] = useState<File | undefined>();
  const [info, setInfo] = useState<VideoInfo | null>(null);
  const url = useObjectUrl(file);
  useEffect(() => {
    let cancelled = false;
    if (!file) return;
    videoInfo(file)
      .then((i) => !cancelled && setInfo(i))
      .catch(() => {});
    return () => {
      cancelled = true;
      setInfo(null);
    };
  }, [file]);
  return { file, info, url, onFilesChange: (f: File[]) => setFile(f[0]) };
}

function Preview({
  url,
  info,
  videoRef,
  children,
}: {
  url: string | null;
  info: VideoInfo | null;
  videoRef?: React.RefObject<HTMLVideoElement | null>;
  children?: ReactNode;
}) {
  const { t, locale } = useTool();
  if (!url) return null;
  return (
    <Panel>
      <video
        ref={videoRef}
        src={url}
        controls
        playsInline
        preload="metadata"
        className="max-h-[50vh] w-full rounded-xl bg-black"
      />
      {info && (
        <p className="text-sm text-stone-500">
          {fill(t.video.info, {
            d: fmtTime(locale, info.duration),
            w: formatNumber(locale, info.width),
            h: formatNumber(locale, info.height),
          })}
          {!info.hasAudio && ` · ${t.video.noAudio}`}
        </p>
      )}
      {children}
    </Panel>
  );
}

function useProgress() {
  const [p, setP] = useState<number | null>(null);
  return [p, setP] as const;
}

/** Same container as the input when we can write it, else MP4. */
const keepFormat = (f: File) =>
  /\.webm$/i.test(f.name) || f.type === "video/webm" ? "webm" : "mp4";

/* ================= Compress ================= */

export function CompressVideo() {
  const { t, ui, locale } = useTool();
  const v = t.video;
  const vid = useVideo();
  const [res, setRes] = useState<"orig" | "1080" | "720" | "480">("720");
  const [target, setTarget] = useState<"auto" | "16" | "25" | "custom">("auto");
  const [mb, setMb] = useState<number | "">(10);
  const [progress, setProgress] = useProgress();
  return (
    <FileTool
      {...VIDEO}
      progress={progress}
      onFilesChange={vid.onFilesChange}
      run={async ([f]) => {
        const info = await videoInfo(f);
        const audioBps = info.hasAudio ? 96_000 : 0;
        const size =
          res === "orig"
            ? {}
            : fitShortSide(info.width, info.height, Number(res));
        let bitrate: number | undefined;
        if (target !== "auto") {
          const want = target === "custom" ? Number(mb) || 0 : Number(target);
          const b = bitrateForSize(want, info.duration, audioBps);
          if (!b) throw new ToolError("sizeTooSmall");
          bitrate = b;
        }
        setProgress(0);
        try {
          const blob = await convertVideo(f, {
            format: "mp4",
            video: {
              ...size,
              ...(bitrate ? { bitrate } : { quality: QUALITIES.medium }),
              forceTranscode: true,
            },
            audio: { bitrate: 96_000 },
            onProgress: setProgress,
          });
          // already lean: re-encoding only made it bigger, so hand back the original
          if (blob.size >= f.size && keepFormat(f) === "mp4") {
            return [{ blob: f, name: f.name, before: f.size, kept: true }];
          }
          return [
            { blob, name: `${baseName(f.name)}-small.mp4`, before: f.size },
          ];
        } finally {
          setProgress(null);
        }
      }}
      preview={<Preview url={vid.url} info={vid.info} />}
      options={
        <>
          <Choice
            label={v.resolution}
            value={res}
            onChange={setRes}
            options={[
              { value: "orig", label: v.original },
              { value: "1080", label: "1080p" },
              { value: "720", label: "720p" },
              { value: "480", label: "480p" },
            ]}
          />
          <Choice
            label={v.target}
            value={target}
            onChange={setTarget}
            options={[
              { value: "auto", label: v.targetAuto },
              { value: "16", label: v.target16 },
              { value: "25", label: v.target25 },
              { value: "custom", label: v.targetCustom },
            ]}
          />
          {target === "custom" && (
            <NumberField
              label={v.sizeMb}
              value={mb}
              onChange={setMb}
              min={1}
              max={2000}
              unit={locale === "ar" ? "ميجا" : "MB"}
              incLabel={ui.increase}
              decLabel={ui.decrease}
            />
          )}
          <p className="text-sm leading-6 text-stone-500">{v.hintLocal}</p>
        </>
      }
    />
  );
}

/* ================= Trim ================= */

export function TrimVideo() {
  const { t, locale } = useTool();
  const v = t.video;
  const vid = useVideo();
  const ref = useRef<HTMLVideoElement>(null);
  const dur = vid.info?.duration ?? 0;
  const [range, setRange] = useState<{ file?: File; a: number; b: number }>({
    a: 0,
    b: 0,
  });
  // a new file starts with its whole length selected
  const fresh = range.file !== vid.file;
  const a = fresh ? 0 : range.a;
  const b = fresh || range.b === 0 ? dur : Math.min(range.b, dur);
  const set = (next: { a?: number; b?: number }) =>
    setRange({ file: vid.file, a: next.a ?? a, b: next.b ?? b });
  const [progress, setProgress] = useProgress();
  const step = 0.1;
  return (
    <FileTool
      {...VIDEO}
      progress={progress}
      onFilesChange={vid.onFilesChange}
      run={async ([f]) => {
        if (b - a < 0.2) throw new ToolError("tooShort");
        const format = keepFormat(f);
        setProgress(0);
        try {
          const blob = await convertVideo(f, {
            format,
            trim: { start: a, end: b },
            onProgress: setProgress,
          });
          return [
            { blob, name: `${baseName(f.name)}-cut.${format}`, before: f.size },
          ];
        } finally {
          setProgress(null);
        }
      }}
      preview={
        <Preview url={vid.url} info={vid.info} videoRef={ref}>
          {dur > 0 && (
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                className={btn()}
                onClick={() =>
                  set({ a: Math.min(ref.current?.currentTime ?? 0, b - step) })
                }
              >
                {v.startHere}
              </button>
              <button
                type="button"
                className={btn()}
                onClick={() =>
                  set({
                    b: Math.max(ref.current?.currentTime ?? dur, a + step),
                  })
                }
              >
                {v.endHere}
              </button>
            </div>
          )}
        </Preview>
      }
      options={
        dur > 0 ? (
          <>
            <RangeField
              label={v.start}
              value={Math.round(a * 10) / 10}
              onChange={(x) => set({ a: Math.min(x, b - step) })}
              min={0}
              max={Math.floor(dur * 10) / 10}
              step={step}
              display={fmtTime(locale, a)}
            />
            <RangeField
              label={v.end}
              value={Math.round(b * 10) / 10}
              onChange={(x) => set({ b: Math.max(x, a + step) })}
              min={0}
              max={Math.floor(dur * 10) / 10}
              step={step}
              display={fmtTime(locale, b)}
            />
            <p className="text-sm font-bold">
              {fill(v.length, { d: fmtTime(locale, Math.max(0, b - a)) })}
            </p>
            <p className="text-sm leading-6 text-stone-500">{v.hintLocal}</p>
          </>
        ) : (
          <p className="text-sm leading-6 text-stone-500">{v.hintLocal}</p>
        )
      }
    />
  );
}

/* ================= To GIF ================= */

export function VideoToGif() {
  const { t, locale } = useTool();
  const v = t.video;
  const vid = useVideo();
  const dur = vid.info?.duration ?? 0;
  const [start, setStart] = useState(0);
  const [secs, setSecs] = useState(4);
  const [width, setWidth] = useState<"320" | "480" | "640">("480");
  const [fps, setFps] = useState<"10" | "15">("10");
  const [progress, setProgress] = useProgress();
  const s = Math.min(start, Math.max(0, dur - 0.5));
  // what will actually be cut: never past the end of the video
  const len = dur > 0 ? Math.min(secs, Math.max(0.5, dur - s)) : secs;
  return (
    <FileTool
      {...VIDEO}
      progress={progress}
      onFilesChange={vid.onFilesChange}
      run={async ([f]) => {
        setProgress(0);
        try {
          const gif = await videoToGif(f, {
            start: s,
            seconds: len,
            width: Number(width),
            fps: Number(fps),
            onProgress: setProgress,
          });
          return [{ blob: gif.blob, name: gif.name, before: f.size }];
        } finally {
          setProgress(null);
        }
      }}
      preview={<Preview url={vid.url} info={vid.info} />}
      options={
        <>
          {dur > 0 && (
            <RangeField
              label={v.start}
              value={Math.round(s * 10) / 10}
              onChange={setStart}
              min={0}
              max={Math.max(0, Math.floor((dur - 0.5) * 10) / 10)}
              step={0.1}
              display={fmtTime(locale, s)}
            />
          )}
          <RangeField
            label={v.gifLength}
            value={secs}
            onChange={setSecs}
            min={1}
            max={15}
            step={0.5}
            display={fill(v.seconds, {
              n: formatNumber(locale, Math.round(len * 10) / 10),
            })}
          />
          <Choice
            label={v.width}
            value={width}
            onChange={setWidth}
            options={(["320", "480", "640"] as const).map((w) => ({
              value: w,
              label: `${formatNumber(locale, Number(w))} px`,
            }))}
          />
          <Choice
            label={v.fps}
            value={fps}
            onChange={setFps}
            options={(["10", "15"] as const).map((x) => ({
              value: x,
              label: fill(v.fpsN, { n: formatNumber(locale, Number(x)) }),
            }))}
          />
          <p className="text-sm leading-6 text-stone-500">{v.gifHint}</p>
        </>
      }
    />
  );
}

/* ================= Convert ================= */

export function ConvertVideo() {
  const { t } = useTool();
  const v = t.video;
  const vid = useVideo();
  const [format, setFormat] = useState<"mp4" | "webm">("mp4");
  const [quality, setQuality] = useState<QualityKey>("high");
  const [progress, setProgress] = useProgress();
  return (
    <FileTool
      {...VIDEO}
      progress={progress}
      onFilesChange={vid.onFilesChange}
      run={async ([f]) => {
        setProgress(0);
        try {
          const blob = await convertVideo(f, {
            format,
            video: { quality: QUALITIES[quality] },
            audio: { quality: QUALITIES[quality] },
            onProgress: setProgress,
          });
          return [
            { blob, name: `${baseName(f.name)}.${format}`, before: f.size },
          ];
        } finally {
          setProgress(null);
        }
      }}
      preview={<Preview url={vid.url} info={vid.info} />}
      options={
        <>
          <Choice
            label={v.format}
            value={format}
            onChange={setFormat}
            options={[
              { value: "mp4", label: "MP4" },
              { value: "webm", label: "WebM" },
            ]}
          />
          <Choice
            label={v.quality}
            value={quality}
            onChange={setQuality}
            options={[
              { value: "high", label: v.qHigh },
              { value: "medium", label: v.qMedium },
              { value: "low", label: v.qLow },
            ]}
          />
          <p className="text-sm leading-6 text-stone-500">{v.convertHint}</p>
        </>
      }
    />
  );
}

/* ================= Mute ================= */

export function MuteVideo() {
  const { t } = useTool();
  const vid = useVideo();
  const [progress, setProgress] = useProgress();
  return (
    <FileTool
      {...VIDEO}
      progress={progress}
      onFilesChange={vid.onFilesChange}
      run={async ([f]) => {
        const format = keepFormat(f);
        setProgress(0);
        try {
          const blob = await convertVideo(f, {
            format,
            audio: { discard: true },
            onProgress: setProgress,
          });
          return [
            {
              blob,
              name: `${baseName(f.name)}-muted.${format}`,
              before: f.size,
            },
          ];
        } finally {
          setProgress(null);
        }
      }}
      preview={<Preview url={vid.url} info={vid.info} />}
      options={
        <p className="text-sm leading-6 text-stone-500">{t.video.muteHint}</p>
      }
    />
  );
}

/* ================= To MP3 ================= */

export function VideoToMp3() {
  const { t, locale } = useTool();
  const v = t.video;
  const vid = useVideo();
  const [kbps, setKbps] = useState<"128" | "192" | "320">("192");
  const [progress, setProgress] = useProgress();
  return (
    <FileTool
      {...VIDEO}
      progress={progress}
      onFilesChange={vid.onFilesChange}
      run={async ([f]) => {
        const info = await videoInfo(f);
        if (!info.hasAudio) throw new ToolError("noAudioTrack");
        setProgress(0);
        try {
          const blob = await convertVideo(f, {
            format: "mp3",
            audio: { bitrate: Number(kbps) * 1000 },
            onProgress: setProgress,
          });
          return [{ blob, name: `${baseName(f.name)}.mp3`, before: f.size }];
        } finally {
          setProgress(null);
        }
      }}
      preview={<Preview url={vid.url} info={vid.info} />}
      options={
        <>
          <Choice
            label={v.bitrate}
            value={kbps}
            onChange={setKbps}
            options={(["128", "192", "320"] as const).map((k) => ({
              value: k,
              label: `${formatNumber(locale, Number(k))} kbps`,
            }))}
          />
          <p className="text-sm leading-6 text-stone-500">{v.mp3Hint}</p>
        </>
      }
    />
  );
}
