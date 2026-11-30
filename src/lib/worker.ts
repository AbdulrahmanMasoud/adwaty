import "server-only";

/**
 * Client for the internal heavy-tools worker (worker/, Go). It is reachable
 * only on the Dokploy network; the shared token keeps anything else out.
 */
export type WorkerResult<T> =
  { ok: true; data: T } | { ok: false; status: number; error: string };

// Under Cloudflare's 100 s cut-off, above the worker's own wait + job limits
const TIMEOUT_MS = 95_000;

export async function callWorker<T>(
  path: string,
  body: Blob,
  query: Record<string, string>,
): Promise<WorkerResult<T>> {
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
    const json = (await res.json().catch(() => ({}))) as Record<
      string,
      unknown
    >;
    if (res.ok) return { ok: true, data: json as T };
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
