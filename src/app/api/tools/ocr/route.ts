import { clientIp, rateLimit } from "@/lib/rate-limit";
import { callWorker } from "@/lib/worker";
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

  let form: FormData;
  try {
    form = await request.formData();
  } catch {
    return Response.json({ error: "bad_body" }, { status: 400 });
  }
  const file = form.get("file");
  const lang = String(form.get("lang") ?? "");
  const layout = String(form.get("layout") ?? "auto");

  if (!(file instanceof Blob))
    return Response.json({ error: "bad_body" }, { status: 400 });
  if (file.size > OCR_MAX_BYTES)
    return Response.json({ error: "too_big" }, { status: 413 });
  if (!["image/jpeg", "image/png"].includes(file.type))
    return Response.json({ error: "unsupported" }, { status: 415 });
  const parts = lang.split("+");
  if (
    parts.length > 3 ||
    !parts.every((p) => (OCR_LANGS as readonly string[]).includes(p))
  )
    return Response.json({ error: "bad_lang" }, { status: 400 });
  if (!LAYOUTS.has(layout))
    return Response.json({ error: "bad_layout" }, { status: 400 });

  const res = await callWorker<{ text: string }>("/v1/ocr", file, {
    lang,
    layout,
  });
  if (!res.ok)
    return Response.json({ error: res.error }, { status: res.status });
  return Response.json({ text: res.data.text });
}
