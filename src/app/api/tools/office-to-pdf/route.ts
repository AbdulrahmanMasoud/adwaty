import { clientIp, rateLimit } from "@/lib/rate-limit";
import { callWorkerBlob } from "@/lib/worker";
import {
  ALL_OFFICE_EXTS,
  extOf,
  OFFICE_MAX_BYTES,
} from "@/tools/engine/office";

/**
 * POST multipart { file: .docx/.xlsx/.pptx/… } → application/pdf.
 * LibreOffice (via Gotenberg, behind the worker's queue) does the work.
 * Nothing is stored.
 */
export async function POST(request: Request) {
  const ip = clientIp(request.headers);
  const { ok } = await rateLimit(`office:${ip}`, 20, 600);
  if (!ok) return Response.json({ error: "rate_limited" }, { status: 429 });

  let form: FormData;
  try {
    form = await request.formData();
  } catch {
    return Response.json({ error: "bad_body" }, { status: 400 });
  }
  const file = form.get("file");
  if (!(file instanceof File) || file.size === 0)
    return Response.json({ error: "bad_body" }, { status: 400 });
  if (file.size > OFFICE_MAX_BYTES)
    return Response.json({ error: "too_big" }, { status: 413 });
  const ext = extOf(file.name);
  if (!ALL_OFFICE_EXTS.includes(ext))
    return Response.json({ error: "bad_type" }, { status: 415 });

  const res = await callWorkerBlob(
    "/v1/office-to-pdf",
    new Blob([file], { type: "application/octet-stream" }),
    { ext },
  );
  if (!res.ok)
    return Response.json({ error: res.error }, { status: res.status });
  return new Response(res.data, {
    headers: { "Content-Type": "application/pdf", "Cache-Control": "no-store" },
  });
}
