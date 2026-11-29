"use client";

import { ToolError } from "./errors";

/** Decodes any audio (or video's audio track) the browser understands. */
export async function decodeAudio(
  file: Blob & { name?: string },
): Promise<AudioBuffer> {
  const ctx = new AudioContext();
  try {
    return await ctx.decodeAudioData(await file.arrayBuffer());
  } catch {
    throw new ToolError("unsupportedAudio", { name: file.name ?? "" });
  } finally {
    ctx.close();
  }
}

/** Copy of [start, end) seconds with optional fades (seconds). */
export function sliceAudio(
  buf: AudioBuffer,
  start: number,
  end: number,
  fadeIn = 0,
  fadeOut = 0,
) {
  const sr = buf.sampleRate;
  const a = Math.max(0, Math.floor(start * sr));
  const b = Math.min(buf.length, Math.floor(end * sr));
  if (b - a < sr * 0.05) throw new ToolError("tooShort");
  const out = new AudioBuffer({
    length: b - a,
    numberOfChannels: buf.numberOfChannels,
    sampleRate: sr,
  });
  const fi = Math.floor(fadeIn * sr);
  const fo = Math.floor(fadeOut * sr);
  for (let ch = 0; ch < buf.numberOfChannels; ch++) {
    const src = buf.getChannelData(ch).subarray(a, b);
    const dst = out.getChannelData(ch);
    dst.set(src);
    for (let i = 0; i < fi && i < dst.length; i++) dst[i] *= i / fi;
    for (let i = 0; i < fo && i < dst.length; i++)
      dst[dst.length - 1 - i] *= i / fo;
  }
  return out;
}

/** Joins clips (resampled to the first clip's rate), with a gap or crossfade in seconds. */
export async function joinAudio(
  bufs: AudioBuffer[],
  gap: number,
  crossfade: number,
) {
  const sr = bufs[0].sampleRate;
  const channels = Math.max(...bufs.map((b) => b.numberOfChannels));
  const parts = await Promise.all(bufs.map((b) => resample(b, sr, channels)));
  const cf = Math.floor(crossfade * sr);
  const g = Math.floor(gap * sr);
  let length = 0;
  parts.forEach((p, i) => (length += p.length - (i ? cf : 0) + (i ? g : 0)));
  const out = new AudioBuffer({
    length,
    numberOfChannels: channels,
    sampleRate: sr,
  });
  for (let ch = 0; ch < channels; ch++) {
    const dst = out.getChannelData(ch);
    let at = 0;
    parts.forEach((p, i) => {
      const src = p.getChannelData(ch);
      if (i) at += g - cf;
      for (let k = 0; k < src.length; k++) {
        let v = src[k];
        if (i && k < cf) v *= k / cf; // fade in over the previous tail
        if (i < parts.length - 1 && k >= src.length - cf) {
          const tail = src.length - k;
          v *= tail / cf;
        }
        dst[at + k] += v;
      }
      at += src.length;
    });
  }
  return out;
}

async function resample(buf: AudioBuffer, sr: number, channels: number) {
  if (buf.sampleRate === sr && buf.numberOfChannels === channels) return buf;
  const ctx = new OfflineAudioContext(
    channels,
    Math.ceil(buf.duration * sr),
    sr,
  );
  const src = ctx.createBufferSource();
  src.buffer = buf;
  src.connect(ctx.destination);
  src.start();
  return ctx.startRendering();
}

const toInt16 = (f: Float32Array) => {
  const out = new Int16Array(f.length);
  for (let i = 0; i < f.length; i++) {
    const s = Math.max(-1, Math.min(1, f[i]));
    out[i] = s < 0 ? s * 0x8000 : s * 0x7fff;
  }
  return out;
};

export function encodeWav(buf: AudioBuffer): Blob {
  const ch = Math.min(2, buf.numberOfChannels);
  const len = buf.length * ch * 2;
  const view = new DataView(new ArrayBuffer(44 + len));
  const str = (o: number, s: string) =>
    [...s].forEach((c, i) => view.setUint8(o + i, c.charCodeAt(0)));
  str(0, "RIFF");
  view.setUint32(4, 36 + len, true);
  str(8, "WAVE");
  str(12, "fmt ");
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, ch, true);
  view.setUint32(24, buf.sampleRate, true);
  view.setUint32(28, buf.sampleRate * ch * 2, true);
  view.setUint16(32, ch * 2, true);
  view.setUint16(34, 16, true);
  str(36, "data");
  view.setUint32(40, len, true);
  const data = Array.from({ length: ch }, (_, c) =>
    toInt16(buf.getChannelData(c)),
  );
  let o = 44;
  for (let i = 0; i < buf.length; i++)
    for (let c = 0; c < ch; c++, o += 2) view.setInt16(o, data[c][i], true);
  return new Blob([view.buffer], { type: "audio/wav" });
}

/** MP3 via lamejs, in chunks so the page stays responsive. */
export async function encodeMp3(
  buf: AudioBuffer,
  kbps = 192,
  onProgress?: (p: number) => void,
): Promise<Blob> {
  const { Mp3Encoder } = await import("@breezystack/lamejs");
  // lame supports 32/44.1/48 kHz (and lower); anything else is resampled
  const rate = [48000, 44100, 32000, 24000, 22050, 16000].includes(
    buf.sampleRate,
  )
    ? buf.sampleRate
    : 44100;
  const ch = Math.min(2, buf.numberOfChannels);
  const src = rate === buf.sampleRate ? buf : await resample(buf, rate, ch);
  const enc = new Mp3Encoder(ch, rate, kbps);
  const left = toInt16(src.getChannelData(0));
  const right = ch > 1 ? toInt16(src.getChannelData(1)) : undefined;
  const out: Uint8Array[] = [];
  const block = 1152 * 20;
  for (let i = 0; i < left.length; i += block) {
    const l = left.subarray(i, i + block);
    const r = right?.subarray(i, i + block);
    const mp3 = r ? enc.encodeBuffer(l, r) : enc.encodeBuffer(l);
    if (mp3.length) out.push(mp3);
    if ((i / block) % 40 === 0) {
      onProgress?.(i / left.length);
      await new Promise((res) => setTimeout(res, 0));
    }
  }
  const end = enc.flush();
  if (end.length) out.push(end);
  return new Blob(out as BlobPart[], { type: "audio/mpeg" });
}

/** Peak per pixel column, for drawing a waveform. */
export function peaks(buf: AudioBuffer, columns: number) {
  const data = buf.getChannelData(0);
  const step = Math.max(1, Math.floor(data.length / columns));
  const out = new Float32Array(columns);
  for (let c = 0; c < columns; c++) {
    let max = 0;
    const from = c * step;
    for (let i = from; i < from + step && i < data.length; i += 4) {
      const v = Math.abs(data[i]);
      if (v > max) max = v;
    }
    out[c] = max;
  }
  return out;
}

/** Best container the browser can record to. */
export function recorderType(kind: "audio" | "video") {
  const options =
    kind === "audio"
      ? [
          "audio/webm;codecs=opus",
          "audio/mp4",
          "audio/ogg;codecs=opus",
          "audio/webm",
        ]
      : [
          "video/mp4;codecs=avc1",
          "video/webm;codecs=vp9,opus",
          "video/webm;codecs=vp8,opus",
          "video/webm",
          "video/mp4",
        ];
  return (
    options.find(
      (t) =>
        typeof MediaRecorder !== "undefined" &&
        MediaRecorder.isTypeSupported(t),
    ) ?? ""
  );
}

export const extFor = (mime: string) =>
  mime.includes("mp4")
    ? mime.startsWith("audio")
      ? "m4a"
      : "mp4"
    : mime.includes("ogg")
      ? "ogg"
      : "webm";

/* ---------------- volume ---------------- */

/** Changes loudness by `db`; with `normalize`, scales so the loudest peak is at -1 dBFS. */
export function gainAudio(buf: AudioBuffer, db: number, normalize: boolean) {
  let peak = 0;
  for (let ch = 0; ch < buf.numberOfChannels; ch++) {
    const d = buf.getChannelData(ch);
    for (let i = 0; i < d.length; i++) {
      const v = Math.abs(d[i]);
      if (v > peak) peak = v;
    }
  }
  const g = normalize
    ? peak > 0
      ? 10 ** (-1 / 20) / peak
      : 1
    : 10 ** (db / 20);
  const out = new AudioBuffer({
    length: buf.length,
    numberOfChannels: buf.numberOfChannels,
    sampleRate: buf.sampleRate,
  });
  let clipped = 0;
  for (let ch = 0; ch < buf.numberOfChannels; ch++) {
    const s = buf.getChannelData(ch);
    const d = out.getChannelData(ch);
    for (let i = 0; i < s.length; i++) {
      let v = s[i] * g;
      // soft limit instead of hard clipping when boosting
      if (v > 1 || v < -1) {
        clipped++;
        v = Math.tanh(v);
      }
      d[i] = v;
    }
  }
  return { buf: out, peakDb: 20 * Math.log10(peak || 1e-9), clipped };
}

/* ---------------- speed ---------------- */

/**
 * Plays faster or slower. With `keepPitch` it uses WSOLA (overlap-add of
 * windowed frames, each nudged to line up with the previous one), which keeps
 * voices sounding natural; without it, it simply resamples (chipmunk effect).
 */
export function changeSpeed(
  buf: AudioBuffer,
  speed: number,
  keepPitch: boolean,
) {
  const sr = buf.sampleRate;
  const chs = buf.numberOfChannels;
  const outLen = Math.max(1, Math.round(buf.length / speed));
  const out = new AudioBuffer({
    length: outLen,
    numberOfChannels: chs,
    sampleRate: sr,
  });
  if (!keepPitch) {
    for (let ch = 0; ch < chs; ch++) {
      const s = buf.getChannelData(ch);
      const d = out.getChannelData(ch);
      for (let i = 0; i < outLen; i++) {
        const p = i * speed;
        const a = Math.floor(p);
        const f = p - a;
        d[i] = (s[a] ?? 0) * (1 - f) + (s[a + 1] ?? 0) * f;
      }
    }
    return out;
  }
  const N = Math.round(sr * 0.04) & ~1; // 40 ms frames
  const Hs = N / 2;
  const tol = Math.round(sr * 0.008);
  const win = new Float32Array(N);
  for (let i = 0; i < N; i++)
    win[i] = 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / N);
  // the frame positions are chosen on a mono mix, then applied to every channel
  const mono = new Float32Array(buf.length);
  for (let ch = 0; ch < chs; ch++) {
    const s = buf.getChannelData(ch);
    for (let i = 0; i < s.length; i++) mono[i] += s[i] / chs;
  }
  const picks: number[] = [];
  let prev = 0;
  for (let k = 0; k * Hs + N < outLen + N; k++) {
    const ideal = Math.round(k * Hs * speed);
    if (ideal + N > buf.length) break;
    let best = ideal;
    if (k > 0) {
      const nat = prev + Hs;
      if (nat + N <= buf.length) {
        let bestC = -Infinity;
        for (let d = -tol; d <= tol; d += 2) {
          const p = ideal + d;
          if (p < 0 || p + N > buf.length) continue;
          let c = 0;
          for (let i = 0; i < N; i += 8) c += mono[p + i] * mono[nat + i];
          if (c > bestC) {
            bestC = c;
            best = p;
          }
        }
      }
    }
    picks.push(best);
    prev = best;
  }
  const norm = new Float32Array(outLen + N);
  picks.forEach((_, k) => {
    for (let i = 0; i < N; i++) norm[k * Hs + i] += win[i];
  });
  for (let ch = 0; ch < chs; ch++) {
    const s = buf.getChannelData(ch);
    const acc = new Float32Array(outLen + N);
    picks.forEach((p, k) => {
      const o = k * Hs;
      for (let i = 0; i < N; i++) acc[o + i] += s[p + i] * win[i];
    });
    const d = out.getChannelData(ch);
    for (let i = 0; i < outLen; i++)
      d[i] = norm[i] > 1e-3 ? acc[i] / norm[i] : 0;
  }
  return out;
}
