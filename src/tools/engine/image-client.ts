"use client";

import { runImageJob, type ImageJob, type ImageResult } from "./image-ops";
import { toToolError } from "./errors";

/**
 * Runs image jobs in a Web Worker so the page stays responsive.
 * Falls back to the main thread where workers can't use OffscreenCanvas.
 */
let worker: Worker | null | undefined;
let seq = 0;
const pending = new Map<
  number,
  { resolve: (r: ImageResult) => void; reject: (e: unknown) => void }
>();

function getWorker(): Worker | null {
  if (worker !== undefined) return worker;
  if (typeof Worker === "undefined" || typeof OffscreenCanvas === "undefined")
    return (worker = null);
  try {
    worker = new Worker(new URL("./image.worker.ts", import.meta.url), {
      type: "module",
    });
    worker.onmessage = (e) => {
      const { id, ok, result, error } = e.data;
      const p = pending.get(id);
      if (!p) return;
      pending.delete(id);
      if (ok) p.resolve(result);
      else p.reject(toToolError(error));
    };
    worker.onerror = () => {
      // Worker failed to load: reject what's waiting and stop using it
      for (const p of pending.values()) p.reject(toToolError(null));
      pending.clear();
      worker = null;
    };
  } catch {
    worker = null;
  }
  return worker;
}

export async function processImage(
  file: File,
  job: ImageJob,
): Promise<ImageResult> {
  const w = getWorker();
  if (!w) {
    try {
      return await runImageJob(file, job);
    } catch (e) {
      throw toToolError(e);
    }
  }
  const id = ++seq;
  return new Promise((resolve, reject) => {
    pending.set(id, { resolve, reject });
    w.postMessage({ id, file, job });
  });
}
