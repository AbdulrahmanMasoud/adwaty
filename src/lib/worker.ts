import "server-only";

/**
 * Client for the internal heavy-tools worker (worker/, Go). It is reachable
 * only on the Dokploy network; the shared token keeps anything else out.
 */
export type WorkerError = { ok: false; status: number; error: string };
export type WorkerResult<T> = { ok: true; data: T } | WorkerError;

// Under Cloudflare's 100 s cut-off, above the worker's own wait + job limits
const TIMEOUT_MS = 95_000;

async function post(
  path: string,
  body: Blob,
  query: Record<string, string>,
): Promise<{ ok: true; res: Response } | WorkerError> {
  const base = process.env.WORKER_URL;
  const token = process.env.WORKER_TOKEN;
  if (!base || !token) return { ok: false, status: 503, error: "unavailable" };
  try {
    const res = await fetch(`${base}${path}?${new URLSearchParams(query)}`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${token}`,
        "Content-Type": body.type || "application/octet-stream",
      },
      body,
      signal: AbortSignal.timeout(TIMEOUT_MS),
      cache: "no-store",
    });
    if (res.ok) return { ok: true, res };
    const json = (await res.json().catch(() => ({}))) as { error?: unknown };
    return {
      ok: false,
      status: res.status,
      error: typeof json.error === "string" ? json.error : "failed",
    };
  } catch (e) {
    const timeout = e instanceof DOMException && e.name === "TimeoutError";
    if (!timeout) console.error("[worker]", e);
    return {
      ok: false,
      status: timeout ? 504 : 503,
      error: timeout ? "timeout" : "unavailable",
    };
  }
}

/** POST and read a JSON answer. */
export async function callWorker<T>(
  path: string,
  body: Blob,
  query: Record<string, string> = {},
): Promise<WorkerResult<T>> {
  const r = await post(path, body, query);
  if (!r.ok) return r;
  return { ok: true, data: (await r.res.json()) as T };
}

/** POST and read a binary answer (e.g. a PNG mask). */
export async function callWorkerBlob(
  path: string,
  body: Blob,
  query: Record<string, string> = {},
): Promise<WorkerResult<Blob>> {
  const r = await post(path, body, query);
  if (!r.ok) return r;
  return { ok: true, data: await r.res.blob() };
}

type Upload =
  | { ok: true; file: Blob; form: FormData }
  | { ok: false; error: string; status: number };

/** Reads the `file` field of an upload and checks type and size. */
export async function uploadedImage(
  request: Request,
  maxBytes: number,
): Promise<Upload> {
  let form: FormData;
  try {
    form = await request.formData();
  } catch {
    return { ok: false, error: "bad_body", status: 400 };
  }
  const file = form.get("file");
  if (!(file instanceof Blob))
    return { ok: false, error: "bad_body", status: 400 };
  if (file.size > maxBytes) return { ok: false, error: "too_big", status: 413 };
  if (!["image/jpeg", "image/png"].includes(file.type))
    return { ok: false, error: "unsupported", status: 415 };
  return { ok: true, file, form };
}
