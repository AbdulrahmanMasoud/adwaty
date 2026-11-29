"use client";

import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type PointerEvent,
} from "react";
import {
  Download,
  Mic,
  Monitor,
  Pause,
  Play,
  Square,
  Trash2,
} from "lucide-react";
import { Segmented } from "@/components/ui/choice";
import { RangeField, Toggle } from "@/components/ui/fields";
import { AlertBox } from "@/components/ui/toast";
import { FileTool } from "@/components/tools/file-tool";
import { useTool } from "@/components/tools/tool-context";
import { fill, formatNumber } from "@/i18n/format";
import { cn } from "@/lib/cn";
import {
  decodeAudio,
  encodeMp3,
  encodeWav,
  extFor,
  joinAudio,
  peaks,
  recorderType,
  sliceAudio,
} from "@/tools/engine/audio";
import { baseName, formatBytes, saveFile } from "@/tools/engine/files";
import { btn, Num, Panel } from "./shared";

const isAudio = (f: File) =>
  f.type.startsWith("audio/") ||
  f.type.startsWith("video/") ||
  /\.(mp3|m4a|wav|ogg|oga|opus|aac|flac|webm|mp4|mov)$/i.test(f.name);
const AUDIO = {
  kind: "audio" as const,
  accept: isAudio,
  acceptAttr: "audio/*,video/*",
};

const clock = (s: number, tenths = false) => {
  const m = Math.floor(s / 60);
  const sec = s - m * 60;
  return `${String(m).padStart(2, "0")}:${tenths ? sec.toFixed(1).padStart(4, "0") : String(Math.floor(sec)).padStart(2, "0")}`;
};

async function encode(buf: AudioBuffer, format: "mp3" | "wav") {
  return format === "mp3" ? encodeMp3(buf) : encodeWav(buf);
}

/** Plays an AudioBuffer (or part of it); one at a time. */
function usePlayer() {
  const ctx = useRef<AudioContext | null>(null);
  const src = useRef<AudioBufferSourceNode | null>(null);
  const [playing, setPlaying] = useState(false);
  const stop = useCallback(() => {
    src.current?.stop();
    src.current = null;
    setPlaying(false);
  }, []);
  const play = useCallback(
    (buf: AudioBuffer, from = 0, to = buf.duration) => {
      stop();
      ctx.current ??= new AudioContext();
      const s = ctx.current.createBufferSource();
      s.buffer = buf;
      s.connect(ctx.current.destination);
      s.onended = () => setPlaying(false);
      s.start(0, from, Math.max(0.01, to - from));
      src.current = s;
      setPlaying(true);
    },
    [stop],
  );
  useEffect(
    () => () => {
      src.current?.stop();
      ctx.current?.close();
    },
    [],
  );
  return { play, stop, playing };
}

/* ================= Trim audio ================= */

function Waveform({
  buf,
  start,
  end,
  onSelect,
}: {
  buf: AudioBuffer;
  start: number;
  end: number;
  onSelect: (a: number, b: number) => void;
}) {
  const ref = useRef<HTMLCanvasElement>(null);
  const anchor = useRef<number | null>(null);
  useEffect(() => {
    const c = ref.current!;
    const w = c.clientWidth * 2;
    const h = 200;
    c.width = w;
    c.height = h;
    const x = c.getContext("2d")!;
    const p = peaks(buf, w / 3);
    const a = (start / buf.duration) * w;
    const b = (end / buf.duration) * w;
    x.fillStyle = "rgba(255,90,54,.12)";
    x.fillRect(a, 0, b - a, h);
    p.forEach((v, i) => {
      const px = i * 3;
      const bh = Math.max(2, v * h * 0.9);
      x.fillStyle = px >= a && px <= b ? "#ff5a36" : "#d6d3d1";
      x.fillRect(px, (h - bh) / 2, 2, bh);
    });
    x.fillStyle = "#1c1917";
    x.fillRect(a - 1, 0, 3, h);
    x.fillRect(b - 1, 0, 3, h);
  }, [buf, start, end]);
  const at = (e: PointerEvent<HTMLCanvasElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    return (
      Math.min(1, Math.max(0, (e.clientX - r.left) / r.width)) * buf.duration
    );
  };
  return (
    <canvas
      ref={ref}
      dir="ltr"
      className="h-28 w-full cursor-crosshair touch-none rounded-2xl bg-stone-50"
      onPointerDown={(e) => {
        e.currentTarget.setPointerCapture(e.pointerId);
        const t = at(e);
        // grab the nearer edge if close to one, otherwise start a new selection
        const near =
          Math.abs(t - start) < buf.duration * 0.03
            ? end
            : Math.abs(t - end) < buf.duration * 0.03
              ? start
              : t;
        anchor.current = near;
        if (near === t) onSelect(t, t);
      }}
      onPointerMove={(e) => {
        if (anchor.current === null) return;
        const t = at(e);
        onSelect(Math.min(anchor.current, t), Math.max(anchor.current, t));
      }}
      onPointerUp={() => (anchor.current = null)}
    />
  );
}

export function TrimAudio() {
  const { t, locale } = useTool();
  const a = t.trimAudio;
  const [buf, setBuf] = useState<AudioBuffer | null>(null);
  const [error, setError] = useState(false);
  const [start, setStart] = useState(0);
  const [end, setEnd] = useState(0);
  const [fadeIn, setFadeIn] = useState(false);
  const [fadeOut, setFadeOut] = useState(true);
  const [format, setFormat] = useState<"mp3" | "wav">("mp3");
  const player = usePlayer();

  const onFilesChange = useCallback(async (files: File[]) => {
    setBuf(null);
    setError(false);
    if (!files[0]) return;
    try {
      const b = await decodeAudio(files[0]);
      setBuf(b);
      setStart(0);
      setEnd(Math.min(b.duration, 30));
    } catch {
      setError(true);
    }
  }, []);

  const set = (s: number, e: number) => {
    if (!buf) return;
    setStart(Math.max(0, Math.min(s, buf.duration)));
    setEnd(Math.max(0, Math.min(e, buf.duration)));
  };
  const len = Math.max(0, end - start);

  return (
    <FileTool
      {...AUDIO}
      multiple={false}
      onFilesChange={onFilesChange}
      run={async ([f]) => {
        const src = buf ?? (await decodeAudio(f));
        const cut = sliceAudio(
          src,
          start,
          end,
          fadeIn ? Math.min(1.5, len / 4) : 0,
          fadeOut ? Math.min(2, len / 4) : 0,
        );
        const blob = await encode(cut, format);
        return [
          {
            blob,
            name: `${baseName(f.name)}-trim.${format}`,
            note: clock(cut.duration, true),
          },
        ];
      }}
      preview={
        error ? (
          <AlertBox
            kind="error"
            title={t.errors.unsupportedAudio.replace("{name}", "")}
          />
        ) : (
          buf && (
            <Panel>
              <Waveform buf={buf} start={start} end={end} onSelect={set} />
              <div className="grid grid-cols-2 gap-3">
                <Num
                  label={a.start}
                  value={Number(start.toFixed(1))}
                  onChange={(v) =>
                    set(v === "" ? 0 : v, Math.max(end, v === "" ? 0 : v))
                  }
                  step={0.5}
                  max={buf.duration}
                  decimal
                  unit="s"
                />
                <Num
                  label={a.end}
                  value={Number(end.toFixed(1))}
                  onChange={(v) =>
                    set(Math.min(start, v === "" ? 0 : v), v === "" ? 0 : v)
                  }
                  step={0.5}
                  max={buf.duration}
                  decimal
                  unit="s"
                />
              </div>
              <div className="flex flex-wrap items-center gap-3">
                <button
                  type="button"
                  className={btn(true)}
                  disabled={len < 0.1}
                  onClick={() =>
                    player.playing
                      ? player.stop()
                      : player.play(buf, start, end)
                  }
                >
                  {player.playing ? (
                    <Square className="size-4" aria-hidden="true" />
                  ) : (
                    <Play className="size-4" aria-hidden="true" />
                  )}
                  {player.playing ? a.stop : a.play}
                </button>
                <p className="text-sm font-bold text-stone-600">
                  {fill(a.length, {
                    s: clock(len, true),
                    total: clock(buf.duration),
                  })}
                </p>
              </div>
              <p className="text-sm text-stone-500">{a.dragHint}</p>
            </Panel>
          )
        )
      }
      options={
        <>
          <button
            type="button"
            className={cn(btn(), "w-full")}
            disabled={!buf}
            onClick={() =>
              buf && set(start, Math.min(buf.duration, start + 30))
            }
          >
            {a.ringtone}
          </button>
          <Toggle label={a.fadeIn} checked={fadeIn} onChange={setFadeIn} />
          <Toggle label={a.fadeOut} checked={fadeOut} onChange={setFadeOut} />
          <Segmented
            label={a.format}
            value={format}
            onChange={setFormat}
            options={[
              { value: "mp3", label: "MP3" },
              { value: "wav", label: "WAV" },
            ]}
          />
          <p className="text-xs text-stone-500">
            {fill(a.note, { n: formatNumber(locale, 30) })}
          </p>
        </>
      }
    />
  );
}

/* ================= Merge audio ================= */

export function MergeAudio() {
  const { t } = useTool();
  const m = t.mergeAudio;
  const [join, setJoin] = useState<"gap" | "fade">("gap");
  const [seconds, setSeconds] = useState(0);
  const [format, setFormat] = useState<"mp3" | "wav">("mp3");
  return (
    <FileTool
      {...AUDIO}
      multiple
      orderable
      min={2}
      run={async (files) => {
        const bufs = [];
        for (const f of files) bufs.push(await decodeAudio(f));
        const out = await joinAudio(
          bufs,
          join === "gap" ? seconds : 0,
          join === "fade"
            ? Math.min(seconds, ...bufs.map((b) => b.duration / 2))
            : 0,
        );
        const blob = await encode(out, format);
        return [{ blob, name: `merged.${format}`, note: clock(out.duration) }];
      }}
      options={
        <>
          <Segmented
            label={m.join}
            value={join}
            onChange={setJoin}
            options={[
              { value: "gap", label: m.gap },
              { value: "fade", label: m.crossfade },
            ]}
          />
          <RangeField
            label={m.seconds}
            value={seconds}
            onChange={setSeconds}
            min={0}
            max={5}
            unit="s"
          />
          <Segmented
            label={m.format}
            value={format}
            onChange={setFormat}
            options={[
              { value: "mp3", label: "MP3" },
              { value: "wav", label: "WAV" },
            ]}
          />
        </>
      }
    />
  );
}

/* ================= Voice recorder ================= */

type Take = { id: number; blob: Blob; url: string; seconds: number };

export function VoiceRecorder() {
  const { t, locale } = useTool();
  const v = t.voiceRecorder;
  const [state, setState] = useState<"idle" | "recording" | "paused">("idle");
  const [denied, setDenied] = useState(false);
  const [elapsed, setElapsed] = useState(0);
  const [level, setLevel] = useState(0);
  const [takes, setTakes] = useState<Take[]>([]);
  const [busy, setBusy] = useState<number | null>(null);
  const rec = useRef<MediaRecorder | null>(null);
  const stream = useRef<MediaStream | null>(null);
  const ctx = useRef<AudioContext | null>(null);
  const timing = useRef({ started: 0, before: 0 });
  const id = useRef(1);

  useEffect(() => {
    if (state !== "recording") return;
    const tick = setInterval(
      () =>
        setElapsed(
          timing.current.before + (Date.now() - timing.current.started) / 1000,
        ),
      200,
    );
    return () => clearInterval(tick);
  }, [state]);

  const cleanup = () => {
    stream.current?.getTracks().forEach((tr) => tr.stop());
    stream.current = null;
    ctx.current?.close();
    ctx.current = null;
    setLevel(0);
  };
  useEffect(
    () => () => {
      cleanup();
      setTakes(
        (list) => (list.forEach((x) => URL.revokeObjectURL(x.url)), list),
      );
    },
    [],
  );

  const start = async () => {
    setDenied(false);
    try {
      stream.current = await navigator.mediaDevices.getUserMedia({
        audio: { echoCancellation: true, noiseSuppression: true },
      });
    } catch {
      setDenied(true);
      return;
    }
    // level meter
    ctx.current = new AudioContext();
    const an = ctx.current.createAnalyser();
    an.fftSize = 512;
    ctx.current.createMediaStreamSource(stream.current).connect(an);
    const data = new Uint8Array(an.fftSize);
    const loop = () => {
      if (!ctx.current) return;
      an.getByteTimeDomainData(data);
      let peak = 0;
      for (const d of data) peak = Math.max(peak, Math.abs(d - 128));
      setLevel(peak / 128);
      requestAnimationFrame(loop);
    };
    loop();

    const type = recorderType("audio");
    const r = new MediaRecorder(
      stream.current,
      type ? { mimeType: type } : undefined,
    );
    const chunks: Blob[] = [];
    r.ondataavailable = (e) => e.data.size && chunks.push(e.data);
    r.onstop = () => {
      const blob = new Blob(chunks, {
        type: r.mimeType || type || "audio/webm",
      });
      const seconds = timing.current.before;
      setTakes((list) => [
        { id: id.current++, blob, url: URL.createObjectURL(blob), seconds },
        ...list,
      ]);
      cleanup();
    };
    r.start(1000);
    rec.current = r;
    timing.current = { started: Date.now(), before: 0 };
    setElapsed(0);
    setState("recording");
  };

  const pause = () => {
    if (!rec.current) return;
    if (state === "recording") {
      rec.current.pause();
      timing.current.before += (Date.now() - timing.current.started) / 1000;
      setState("paused");
    } else {
      rec.current.resume();
      timing.current.started = Date.now();
      setState("recording");
    }
  };
  const stop = () => {
    if (state === "recording")
      timing.current.before += (Date.now() - timing.current.started) / 1000;
    setElapsed(timing.current.before);
    rec.current?.stop();
    rec.current = null;
    setState("idle");
  };

  const toMp3 = async (take: Take) => {
    setBusy(take.id);
    try {
      const blob = await encodeMp3(await decodeAudio(take.blob), 128);
      saveFile(blob, `recording-${take.id}.mp3`);
    } finally {
      setBusy(null);
    }
  };

  const supported =
    typeof window === "undefined" ||
    (!!navigator.mediaDevices?.getUserMedia &&
      typeof MediaRecorder !== "undefined");

  return (
    <div className="mt-8 grid grid-cols-1 items-start gap-5 md:grid-cols-2">
      <Panel className="text-center">
        <output
          dir="ltr"
          className="block font-mono text-6xl font-black tabular-nums"
        >
          {clock(elapsed)}
        </output>
        <div
          className="mx-auto flex h-10 max-w-xs items-end justify-center gap-1"
          aria-hidden="true"
        >
          {Array.from({ length: 24 }, (_, i) => (
            <span
              key={i}
              className={cn(
                "w-1.5 rounded-full transition-[height]",
                state === "recording" ? "bg-coral" : "bg-stone-200",
              )}
              style={{
                height: `${Math.max(8, Math.min(100, level * 260 * (0.45 + 0.55 * Math.abs(Math.sin(i * 1.7)))))}%`,
              }}
            />
          ))}
        </div>
        <div className="flex flex-wrap justify-center gap-2">
          {state === "idle" ? (
            <button
              type="button"
              className={cn(btn(true), "h-16 px-8 text-lg")}
              disabled={!supported}
              onClick={start}
            >
              <Mic className="size-6" aria-hidden="true" /> {v.record}
            </button>
          ) : (
            <>
              <button type="button" className={btn()} onClick={pause}>
                {state === "paused" ? (
                  <Play className="size-4" aria-hidden="true" />
                ) : (
                  <Pause className="size-4" aria-hidden="true" />
                )}
                {state === "paused" ? v.resume : v.pause}
              </button>
              <button type="button" className={btn(true)} onClick={stop}>
                <Square className="size-4" aria-hidden="true" /> {v.stop}
              </button>
            </>
          )}
        </div>
        {state === "recording" && (
          <p className="live-dot text-sm font-bold text-red-600">
            {v.recording}
          </p>
        )}
        {denied && <AlertBox kind="error" title={v.denied} />}
        {!supported && <AlertBox kind="warn" title={v.unsupported} />}
        <p className="text-sm text-stone-500">{v.privacy}</p>
      </Panel>
      <div className="space-y-3">
        {takes.length === 0 ? (
          <div className="grid min-h-40 place-items-center rounded-3xl border-2 border-dashed border-stone-200 p-6 text-center text-stone-400">
            {v.empty}
          </div>
        ) : (
          takes.map((take) => (
            <Panel key={take.id}>
              <div className="flex items-center justify-between gap-2">
                <p className="font-bold">
                  {fill(v.take, { n: formatNumber(locale, take.id) })}
                </p>
                <p className="text-sm text-stone-500">
                  <bdi dir="ltr">
                    {clock(take.seconds)} · {formatBytes(take.blob.size)}
                  </bdi>
                </p>
              </div>
              <audio controls src={take.url} className="w-full" />
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  className={btn(true)}
                  disabled={busy === take.id}
                  onClick={() => toMp3(take)}
                >
                  <Download className="size-4" aria-hidden="true" />{" "}
                  {busy === take.id ? v.converting : "MP3"}
                </button>
                <button
                  type="button"
                  className={btn()}
                  onClick={() =>
                    saveFile(
                      take.blob,
                      `recording-${take.id}.${extFor(take.blob.type)}`,
                    )
                  }
                >
                  <Download className="size-4" aria-hidden="true" />{" "}
                  {extFor(take.blob.type).toUpperCase()}
                </button>
                <button
                  type="button"
                  className={btn()}
                  aria-label={t.common.remove}
                  onClick={() => {
                    URL.revokeObjectURL(take.url);
                    setTakes((l) => l.filter((x) => x.id !== take.id));
                  }}
                >
                  <Trash2 className="size-4" aria-hidden="true" />
                </button>
              </div>
            </Panel>
          ))
        )}
      </div>
    </div>
  );
}

/* ================= Screen recorder ================= */

export function ScreenRecorder() {
  const { t } = useTool();
  const s = t.screenRecorder;
  const [mic, setMic] = useState(false);
  const [sysAudio, setSysAudio] = useState(true);
  const [state, setState] = useState<"idle" | "recording">("idle");
  const [elapsed, setElapsed] = useState(0);
  const [video, setVideo] = useState<{ url: string; blob: Blob } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const rec = useRef<MediaRecorder | null>(null);
  const tracks = useRef<MediaStreamTrack[]>([]);
  const audioCtx = useRef<AudioContext | null>(null);
  const started = useRef(0);

  const supported =
    typeof window === "undefined" || !!navigator.mediaDevices?.getDisplayMedia;

  useEffect(() => {
    if (state !== "recording") return;
    const id = setInterval(
      () => setElapsed((Date.now() - started.current) / 1000),
      250,
    );
    return () => clearInterval(id);
  }, [state]);
  useEffect(
    () => () => {
      tracks.current.forEach((tr) => tr.stop());
      audioCtx.current?.close();
    },
    [],
  );

  const stopAll = () => {
    tracks.current.forEach((tr) => tr.stop());
    tracks.current = [];
    audioCtx.current?.close();
    audioCtx.current = null;
  };

  const start = async () => {
    setError(null);
    let display: MediaStream;
    try {
      display = await navigator.mediaDevices.getDisplayMedia({
        video: { frameRate: 30 },
        audio: sysAudio,
      });
    } catch {
      return; // the person cancelled the picker
    }
    let micStream: MediaStream | null = null;
    if (mic) {
      try {
        micStream = await navigator.mediaDevices.getUserMedia({ audio: true });
      } catch {
        setError(s.micDenied);
      }
    }
    tracks.current = [
      ...display.getTracks(),
      ...(micStream?.getTracks() ?? []),
    ];
    // mix screen audio and microphone into one track
    const audioSources = [display, micStream].filter(
      (m): m is MediaStream => !!m && m.getAudioTracks().length > 0,
    );
    let audioTrack: MediaStreamTrack | undefined;
    if (audioSources.length > 1) {
      audioCtx.current = new AudioContext();
      const dest = audioCtx.current.createMediaStreamDestination();
      audioSources.forEach((m) =>
        audioCtx.current!.createMediaStreamSource(m).connect(dest),
      );
      audioTrack = dest.stream.getAudioTracks()[0];
    } else audioTrack = audioSources[0]?.getAudioTracks()[0];
    const out = new MediaStream([
      ...display.getVideoTracks(),
      ...(audioTrack ? [audioTrack] : []),
    ]);

    const type = recorderType("video");
    const r = new MediaRecorder(
      out,
      type ? { mimeType: type, videoBitsPerSecond: 4_000_000 } : undefined,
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
      stopAll();
      setState("idle");
    };
    // the browser's own "Stop sharing" button ends the recording too
    display
      .getVideoTracks()[0]
      .addEventListener("ended", () => r.state !== "inactive" && r.stop());
    r.start(1000);
    rec.current = r;
    started.current = Date.now();
    setElapsed(0);
    setState("recording");
  };

  return (
    <div className="mt-8 grid grid-cols-1 items-start gap-5 md:grid-cols-[320px_minmax(0,1fr)]">
      <Panel>
        {!supported ? (
          <AlertBox kind="warn" title={s.unsupported} />
        ) : (
          <>
            <Toggle
              label={s.sysAudio}
              checked={sysAudio}
              onChange={setSysAudio}
            />
            <Toggle label={s.mic} checked={mic} onChange={setMic} />
            {state === "idle" ? (
              <button
                type="button"
                className={cn(btn(true), "w-full")}
                onClick={start}
              >
                <Monitor className="size-5" aria-hidden="true" /> {s.start}
              </button>
            ) : (
              <button
                type="button"
                className={cn(btn(true), "w-full")}
                onClick={() => rec.current?.stop()}
              >
                <Square className="size-4" aria-hidden="true" /> {s.stop} ·{" "}
                <bdi dir="ltr">{clock(elapsed)}</bdi>
              </button>
            )}
            {error && <AlertBox kind="warn" title={error} />}
            <p className="text-sm text-stone-500">{s.hint}</p>
          </>
        )}
      </Panel>
      {video ? (
        <Panel>
          <video
            src={video.url}
            controls
            className="w-full rounded-2xl bg-ink"
          />
          <button
            type="button"
            className={btn(true)}
            onClick={() =>
              saveFile(
                video.blob,
                `screen-recording.${extFor(video.blob.type)}`,
              )
            }
          >
            <Download className="size-4" aria-hidden="true" /> {s.download} ·{" "}
            <bdi dir="ltr">{formatBytes(video.blob.size)}</bdi>
          </button>
        </Panel>
      ) : (
        <div className="grid min-h-52 place-items-center rounded-3xl border-2 border-dashed border-stone-200 p-6 text-center text-stone-400">
          {state === "recording" ? (
            <span className="live-dot font-bold text-red-600">
              {s.recording}
            </span>
          ) : (
            s.empty
          )}
        </div>
      )}
    </div>
  );
}
