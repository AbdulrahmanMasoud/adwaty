import { clientIp, rateLimit } from "@/lib/rate-limit";
import { callWorker, uploadedImage } from "@/lib/worker";
import { OCR_LANGS, OCR_MAX_BYTES } from "@/tools/engine/ocr";

const LAYOUTS = new Set(["auto", "block"]);

/**
 * POST multipart { file: JPEG/PNG, lang: "ara+eng", layout } → { text }.
 * The browser already shrank and re-encoded the image; this checks it again
 * and hands it to the worker. Nothing is stored.
 */
export async function POST(request: Request) {
  const { ok } = await rateLimit(`ocr:${clientIp(request.headers)}`, 30, 600);
  if (!ok) return Response.json({ error: "rate_limited" }, { status: 429 });

  const up = await uploadedImage(request, OCR_MAX_BYTES);
  if (!up.ok) return Response.json({ error: up.error }, { status: up.status });
  const lang = String(up.form.get("lang") ?? "");
  const layout = String(up.form.get("layout") ?? "auto");

  const parts = lang.split("+");
  if (
    parts.length > 3 ||
    !parts.every((p) => (OCR_LANGS as readonly string[]).includes(p))
  )
    return Response.json({ error: "bad_lang" }, { status: 400 });
  if (!LAYOUTS.has(layout))
    return Response.json({ error: "bad_layout" }, { status: 400 });

  const res = await callWorker<{ text: string }>("/v1/ocr", up.file, {
    lang,
    layout,
  });
  if (!res.ok)
    return Response.json({ error: res.error }, { status: res.status });
  return Response.json({ text: res.data.text });
}
