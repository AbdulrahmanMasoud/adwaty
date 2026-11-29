/// <reference lib="webworker" />
import { runImageJob, type ImageJob } from "./image-ops";
import { ToolError } from "./errors";

type Message = { id: number; file: File; job: ImageJob };

self.onmessage = async (e: MessageEvent<Message>) => {
  const { id, file, job } = e.data;
  try {
    const result = await runImageJob(file, job);
    self.postMessage({ id, ok: true, result });
  } catch (err) {
    const error =
      err instanceof ToolError
        ? { code: err.code, vars: err.vars }
        : { code: "unknown" };
    self.postMessage({ id, ok: false, error });
  }
};
