"use client";

/**
 * Video tools on the device with Mediabunny (MPL-2.0) over WebCodecs: the
 * browser's own hardware encoders, so files never leave the device and a
 * minute of video converts in seconds instead of minutes with ffmpeg.wasm.
 */
import {
  ALL_FORMATS,
  BlobSource,
  BufferTarget,
  CanvasSink,
  Conversion,
  Input,
  Mp3OutputFormat,
  Mp4OutputFormat,
  Output,
  QUALITY_HIGH,
  QUALITY_LOW,
  QUALITY_MEDIUM,
  WebMOutputFormat,
  canEncodeAudio,
  canEncodeVideo,
  type ConversionAudioOptions,
  type ConversionVideoOptions,
  type Quality,
} from "mediabunny";
import { ToolError } from "./errors";
import { baseName } from "./files";
import { canvas } from "./image-edit";

export function isVideo(f: File) {
  return (
    f.type.startsWith("video/") || /\.(mp4|m4v|mov|webm|mkv|avi)$/i.test(f.name)
  );
}

export const QUALITIES = {
  low: QUALITY_LOW,
  medium: QUALITY_MEDIUM,
  high: QUALITY_HIGH,
} satisfies Record<string, Quality>;
export type QualityKey = keyof typeof QUALITIES;

export type VideoInfo = {
  duration: number;
  width: number;
  height: number;
  hasAudio: boolean;
  hasVideo: boolean;
};

function open(file: Blob) {
  return new Input({ formats: ALL_FORMATS, source: new BlobSource(file) });
}

function needWebCodecs() {
  if (
    typeof VideoEncoder === "undefined" ||
    typeof VideoDecoder === "undefined"
  )
    throw new ToolError("noWebCodecs");
}

export async function videoInfo(file: File): Promise<VideoInfo> {
  const input = open(file);
  try {
    const [v, a, duration] = await Promise.all([
      input.getPrimaryVideoTrack(),
      input.getPrimaryAudioTrack(),
      input.computeDuration(),
    ]);
    return {
      duration,
      width: v?.displayWidth ?? 0,
      height: v?.displayHeight ?? 0,
      hasAudio: !!a,
      hasVideo: !!v,
    };
  } catch {
    throw new ToolError("unsupportedVideo", { name: file.name });
  } finally {
    input.dispose();
  }
}

/**
 * MP4 wants H.264 + AAC for the widest playback. When the browser can't
 * encode one of them (AAC on Linux Chrome, say) we name no codec, so a
 * compatible source track is copied as is and Mediabunny picks the rest.
 */
async function codecsFor(format: "mp4" | "webm") {
  if (format === "webm") return { video: "vp9", audio: "opus" } as const;
  return {
    video: (await canEncodeVideo("avc")) ? ("avc" as const) : undefined,
    audio: (await canEncodeAudio("aac")) ? ("aac" as const) : undefined,
  };
}

let mp3Ready: Promise<void> | null = null;
/** Browsers don't encode MP3; this loads a WASM LAME (LGPL) only when asked. */
function ensureMp3() {
  mp3Ready ??= (async () => {
    if (await canEncodeAudio("mp3")) return;
    const { registerMp3Encoder } = await import("@mediabunny/mp3-encoder");
    registerMp3Encoder();
  })();
  return mp3Ready;
}

export type ConvertOptions = {
  format: "mp4" | "webm" | "mp3";
  video?: ConversionVideoOptions;
  audio?: ConversionAudioOptions;
  trim?: { start: number; end: number };
  onProgress?: (p: number) => void;
};

const MIME = { mp4: "video/mp4", webm: "video/webm", mp3: "audio/mpeg" };

export async function convertVideo(file: File, o: ConvertOptions) {
  needWebCodecs();
  const input = open(file);
  try {
    const format =
      o.format === "mp3"
        ? new Mp3OutputFormat()
        : o.format === "webm"
          ? new WebMOutputFormat()
          : new Mp4OutputFormat({ fastStart: "in-memory" });
    if (o.format === "mp3") await ensureMp3();
    const codecs = o.format === "mp3" ? null : await codecsFor(o.format);
    const output = new Output({ format, target: new BufferTarget() });
    const conversion = await Conversion.init({
      input,
      output,
      video:
        o.format === "mp3"
          ? { discard: true }
          : { ...(codecs!.video && { codec: codecs!.video }), ...o.video },
      audio:
        o.format === "mp3"
          ? { codec: "mp3", ...o.audio }
          : { ...(codecs!.audio && { codec: codecs!.audio }), ...o.audio },
      trim: o.trim,
      showWarnings: false,
    });
    if (!conversion.isValid) {
      const why = conversion.discardedTracks.map((d) => d.reason).join(",");
      throw new ToolError(
        why.includes("no_encodable") ? "noWebCodecs" : "unsupportedVideo",
        { name: file.name },
      );
    }
    if (o.onProgress) conversion.onProgress = (p) => o.onProgress!(p);
    await conversion.execute();
    const buf = output.target.buffer;
    if (!buf) throw new ToolError("unknown");
    return new Blob([buf], { type: MIME[o.format] });
  } catch (e) {
    if (e instanceof ToolError) throw e;
    console.error("[video]", e);
    throw new ToolError("unsupportedVideo", { name: file.name });
  } finally {
    input.dispose();
  }
}

/**
 * Bitrate that lands the file near `mb` megabytes for `seconds` of video,
 * leaving room for the audio and the container. Null when it can't look
 * acceptable (under ~150 kb/s).
 */
export function bitrateForSize(mb: number, seconds: number, audioBps: number) {
  const total = (mb * 8 * 1024 * 1024 * 0.94) / Math.max(1, seconds);
  const video = total - audioBps;
  return video >= 150_000 ? Math.floor(video) : null;
}

/** Scales (w, h) so the shorter side is at most `p`, keeping even sizes. */
export function fitShortSide(w: number, h: number, p: number) {
  const k = Math.min(1, p / Math.min(w, h));
  const even = (n: number) => Math.max(2, Math.round((n * k) / 2) * 2);
  // same aspect, so "fill" only absorbs the rounding to even sizes
  return { width: even(w), height: even(h), fit: "fill" as const };
}

/** Frames of [start, start+seconds) as an animated GIF (gifenc, MIT). */
export async function videoToGif(
  file: File,
  o: {
    start: number;
    seconds: number;
    width: number;
    fps: number;
    onProgress?: (p: number) => void;
  },
) {
  needWebCodecs();
  const { GIFEncoder, quantize, applyPalette } = await import("gifenc");
  const input = open(file);
  try {
    const track = await input.getPrimaryVideoTrack();
    if (!track) throw new ToolError("unsupportedVideo", { name: file.name });
    const w = Math.min(o.width, track.displayWidth);
    const h = Math.max(
      2,
      Math.round((w * track.displayHeight) / track.displayWidth),
    );
    const sink = new CanvasSink(track, { width: w, height: h, fit: "fill" });
    const step = 1 / o.fps;
    const times: number[] = [];
    for (let t = o.start; t < o.start + o.seconds; t += step) times.push(t);
    const gif = GIFEncoder();
    const c = canvas(w, h);
    const x = c.getContext("2d", { willReadFrequently: true })!;
    let i = 0;
    for await (const frame of sink.canvasesAtTimestamps(times)) {
      i++;
      if (!frame) continue;
      x.drawImage(frame.canvas, 0, 0, w, h);
      const { data } = x.getImageData(0, 0, w, h);
      const palette = quantize(data, 256);
      gif.writeFrame(applyPalette(data, palette), w, h, {
        palette,
        delay: Math.round(1000 / o.fps),
      });
      o.onProgress?.(i / times.length);
    }
    gif.finish();
    c.width = c.height = 0;
    return {
      blob: new Blob([gif.bytes() as BlobPart], { type: "image/gif" }),
      name: `${baseName(file.name)}.gif`,
      w,
      h,
    };
  } catch (e) {
    if (e instanceof ToolError) throw e;
    console.error("[gif]", e);
    throw new ToolError("unsupportedVideo", { name: file.name });
  } finally {
    input.dispose();
  }
}
