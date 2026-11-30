import { clientIp, rateLimit } from "@/lib/rate-limit";
import { callWorkerBlob, uploadedImage } from "@/lib/worker";
import { BG_MAX_BYTES } from "@/tools/engine/remove-bg";

/**
 * POST multipart { file: JPEG/PNG ≤ 1024 px } → greyscale PNG mask of the
 * same size. The browser applies it to the full-size original, which never
 * leaves the device. Nothing is stored.
 */
export async function POST(request: Request) {
  const ip = clientIp(request.headers);
  const { ok } = await rateLimit(`remove-bg:${ip}`, 30, 600);
  if (!ok) return Response.json({ error: "rate_limited" }, { status: 429 });

  const up = await uploadedImage(request, BG_MAX_BYTES);
  if (!up.ok) return Response.json({ error: up.error }, { status: up.status });

  const res = await callWorkerBlob("/v1/remove-bg", up.file);
  if (!res.ok)
    return Response.json({ error: res.error }, { status: res.status });
  return new Response(res.data, {
    headers: { "Content-Type": "image/png", "Cache-Control": "no-store" },
  });
}
