"use client";

import { useEffect, useRef, useState } from "react";
import { Camera, Download, Square } from "lucide-react";
import { Segmented } from "@/components/ui/choice";
import { RangeField, Toggle } from "@/components/ui/fields";
import { AlertBox } from "@/components/ui/toast";
import { FileTool } from "@/components/tools/file-tool";
import { useTool } from "@/components/tools/tool-context";
import { fill, formatDecimal } from "@/i18n/format";
import { cn } from "@/lib/cn";
import {
  changeSpeed,
  decodeAudio,
  encodeMp3,
  encodeWav,
  extFor,
  gainAudio,
  recorderType,
} from "@/tools/engine/audio";
import { baseName, formatBytes, saveFile } from "@/tools/engine/files";
import { btn, Panel } from "./shared";

const isAudio = (f: File) =>
  f.type.startsWith("audio/") ||
  f.type.startsWith("video/") ||
  /\.(mp3|wav|m4a|aac|ogg|oga|opus|flac|webm|mp4|mov)$/i.test(f.name);
const AUDIO = {
  kind: "audio" as const,
  accept: isAudio,
  acceptAttr: "audio/*,video/*",
};

async function encode(buf: AudioBuffer, format: "mp3" | "wav") {
  return format === "mp3" ? encodeMp3(buf) : encodeWav(buf);
}

function FormatChoice({
  label,
  value,
  onChange,
}: {
  label: string;
  value: "mp3" | "wav";
  onChange: (v: "mp3" | "wav") => void;
}) {
  return (
    <Segmented
      label={label}
      value={value}
      onChange={onChange}
      options={[
        { value: "mp3", label: "MP3" },
        { value: "wav", label: "WAV" },
      ]}
    />
  );
}

/* ================= Volume ================= */

export function AudioVolume() {
  const { t, locale } = useTool();
  const v = t.audioVolume;
  const [mode, setMode] = useState<"db" | "normalize">("db");
  const [db, setDb] = useState(6);
  const [format, setFormat] = useState<"mp3" | "wav">("mp3");
  return (
    <FileTool
      {...AUDIO}
      multiple={false}
      run={async ([f]) => {
        const buf = await decodeAudio(f);
        const r = gainAudio(buf, db, mode === "normalize");
        const blob = await encode(r.buf, format);
        return [
          {
            blob,
            name: `${baseName(f.name)}-${mode === "normalize" ? "normalized" : `${db > 0 ? "+" : ""}${db}db`}.${format}`,
            before: f.size,
            note: r.clipped ? v.limited : undefined,
          },
        ];
      }}
      options={
        <>
          <Segmented
            label={v.mode}
            value={mode}
            onChange={setMode}
            options={[
              { value: "db", label: v.manual },
              { value: "normalize", label: v.normalize },
            ]}
          />
          {mode === "db" && (
            <RangeField
              label={v.change}
              value={db}
              onChange={setDb}
              min={-20}
              max={20}
              unit="dB"
            />
          )}
          <FormatChoice label={v.format} value={format} onChange={setFormat} />
          <p className="text-sm text-stone-500">
            {mode === "normalize"
              ? v.normalizeNote
              : fill(v.dbNote, {
                  x: formatDecimal(locale, 10 ** (db / 20), 2),
                })}
          </p>
        </>
      }
    />
  );
}

/* ================= Speed ================= */

export function AudioSpeed() {
  const { t, locale } = useTool();
  const s = t.audioSpeed;
  const [speed, setSpeed] = useState(150);
  const [keep, setKeep] = useState(true);
  const [format, setFormat] = useState<"mp3" | "wav">("mp3");
  return (
    <FileTool
      {...AUDIO}
      multiple={false}
      run={async ([f]) => {
        const buf = await decodeAudio(f);
        // let the busy state paint before the heavy loop
        await new Promise((r) => setTimeout(r, 30));
        const out = changeSpeed(buf, speed / 100, keep);
        const blob = await encode(out, format);
        return [
          {
            blob,
            name: `${baseName(f.name)}-${speed / 100}x.${format}`,
            before: f.size,
            note: fill(s.length, {
              a: formatDecimal(locale, buf.duration, 1),
              b: formatDecimal(locale, out.duration, 1),
            }),
          },
        ];
      }}
      options={
        <>
          <div className="flex flex-wrap gap-2">
            {[50, 75, 125, 150, 200].map((v) => (
              <button
                key={v}
                type="button"
                aria-pressed={speed === v}
                onClick={() => setSpeed(v)}
                className={cn(
                  "h-10 rounded-full border-2 px-4 font-bold",
                  speed === v
                    ? "border-ink bg-ink text-white"
                    : "border-stone-200 bg-white",
                )}
              >
                <bdi dir="ltr">{v / 100}×</bdi>
              </button>
            ))}
          </div>
          <RangeField
            label={s.speed}
            value={speed}
            onChange={setSpeed}
            min={25}
            max={300}
            step={5}
            unit="%"
          />
          <Toggle label={s.keep} checked={keep} onChange={setKeep} />
          <FormatChoice label={s.format} value={format} onChange={setFormat} />
          <p className="text-sm text-stone-500">
            {keep ? s.keepNote : s.pitchNote}
          </p>
        </>
      }
    />
  );
}

/* ================= Webcam recorder ================= */

const clock = (sec: number) =>
  `${String(Math.floor(sec / 60)).padStart(2, "0")}:${String(Math.floor(sec % 60)).padStart(2, "0")}`;

export function WebcamRecorder() {
  const { t } = useTool();
  const w = t.webcamRecorder;
  const [mic, setMic] = useState(true);
  const [mirror, setMirror] = useState(true);
  const [state, setState] = useState<"idle" | "preview" | "recording">("idle");
  const [elapsed, setElapsed] = useState(0);
  const [video, setVideo] = useState<{ url: string; blob: Blob } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const live = useRef<HTMLVideoElement>(null);
  const stream = useRef<MediaStream | null>(null);
  const rec = useRef<MediaRecorder | null>(null);
  const started = useRef(0);
  const supported =
    typeof window === "undefined" || !!navigator.mediaDevices?.getUserMedia;

  useEffect(() => {
    if (state !== "recording") return;
    const id = setInterval(
      () => setElapsed((Date.now() - started.current) / 1000),
      250,
    );
    return () => clearInterval(id);
  }, [state]);
  useEffect(
    () => () => stream.current?.getTracks().forEach((tr) => tr.stop()),
    [],
  );

  const open = async () => {
    setError(null);
    try {
      const s = await navigator.mediaDevices.getUserMedia({
        video: { width: { ideal: 1280 }, height: { ideal: 720 } },
        audio: mic,
      });
      stream.current = s;
      if (live.current) {
        live.current.srcObject = s;
        await live.current.play().catch(() => {});
      }
      setState("preview");
    } catch {
      setError(w.denied);
    }
  };

  const start = () => {
    const s = stream.current;
    if (!s) return;
    const type = recorderType("video");
    const r = new MediaRecorder(
      s,
      type ? { mimeType: type, videoBitsPerSecond: 3_000_000 } : undefined,
    );
    const chunks: Blob[] = [];
    r.ondataavailable = (e) => e.data.size && chunks.push(e.data);
    r.onstop = () => {
      const blob = new Blob(chunks, {
        type: r.mimeType || type || "video/webm",
      });
      setVideo((old) => {
        if (old) URL.revokeObjectURL(old.url);
        return { blob, url: URL.createObjectURL(blob) };
      });
      setState("preview");
    };
    r.start(1000);
    rec.current = r;
    started.current = Date.now();
    setElapsed(0);
    setState("recording");
  };

  const close = () => {
    stream.current?.getTracks().forEach((tr) => tr.stop());
    stream.current = null;
    setState("idle");
  };

  if (!supported)
    return (
      <div className="mt-8">
        <AlertBox kind="warn" title={w.unsupported} />
      </div>
    );
  return (
    <div className="mt-8 grid grid-cols-1 items-start gap-5 md:grid-cols-[320px_minmax(0,1fr)]">
      <Panel>
        <Toggle label={w.mic} checked={mic} onChange={setMic} />
        <Toggle label={w.mirror} checked={mirror} onChange={setMirror} />
        {state === "idle" && (
          <button
            type="button"
            className={cn(btn(true), "w-full")}
            onClick={open}
          >
            <Camera className="size-5" aria-hidden="true" /> {w.open}
          </button>
        )}
        {state === "preview" && (
          <>
            <button
              type="button"
              className={cn(btn(true), "w-full")}
              onClick={start}
            >
              <span
                className="size-3 rounded-full bg-white"
                aria-hidden="true"
              />{" "}
              {w.record}
            </button>
            <button
              type="button"
              className={cn(btn(), "w-full")}
              onClick={close}
            >
              {w.close}
            </button>
          </>
        )}
        {state === "recording" && (
          <button
            type="button"
            className={cn(btn(true), "w-full")}
            onClick={() => rec.current?.stop()}
          >
            <Square className="size-4" aria-hidden="true" /> {w.stop} ·{" "}
            <bdi dir="ltr">{clock(elapsed)}</bdi>
          </button>
        )}
        {error && <AlertBox kind="warn" title={error} />}
        <p className="text-sm text-stone-500">{w.hint}</p>
      </Panel>
      <div className="space-y-4">
        <div
          className={cn(
            "overflow-hidden rounded-3xl bg-ink",
            state === "idle" && "hidden",
          )}
        >
          <video
            ref={live}
            muted
            playsInline
            className={cn("w-full", mirror && "-scale-x-100")}
          />
        </div>
        {state === "idle" && !video && (
          <div className="grid min-h-52 place-items-center rounded-3xl border-2 border-dashed border-stone-200 p-6 text-center text-stone-400">
            {w.empty}
          </div>
        )}
        {video && (
          <Panel>
            <video
              src={video.url}
              controls
              playsInline
              className="w-full rounded-2xl bg-ink"
            />
            <button
              type="button"
              className={btn(true)}
              onClick={() =>
                saveFile(video.blob, `camera.${extFor(video.blob.type)}`)
              }
            >
              <Download className="size-4" aria-hidden="true" /> {w.download} ·{" "}
              <bdi dir="ltr">{formatBytes(video.blob.size)}</bdi>
            </button>
          </Panel>
        )}
      </div>
    </div>
  );
}
