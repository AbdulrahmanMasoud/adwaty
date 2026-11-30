/**
 * OCR limits shared by the browser and the API route. The worker image ships
 * the same traineddata packs (worker/Dockerfile, worker/ocr.go).
 */
export const OCR_LANGS = [
  "ara",
  "eng",
  "fra",
  "spa",
  "deu",
  "por",
  "tur",
  "ind",
] as const;
export type OcrLang = (typeof OCR_LANGS)[number];

/** BCP-47 tags, for showing language names with Intl.DisplayNames */
export const OCR_BCP47: Record<OcrLang, string> = {
  ara: "ar",
  eng: "en",
  fra: "fr",
  spa: "es",
  deu: "de",
  por: "pt",
  tur: "tr",
  ind: "id",
};

export const OCR_MAX_BYTES = 10 * 1024 * 1024;
/** longest side sent to the server; bigger photos are scaled down first */
export const OCR_MAX_SIDE = 3500;
/** small screenshots are scaled up to about this; Tesseract likes bigger text */
export const OCR_MIN_SIDE = 1600;

/** Scale factor that brings the longest side inside [MIN, MAX], at most ×2 up. */
export function ocrScale(w: number, h: number) {
  const long = Math.max(w, h);
  if (long > OCR_MAX_SIDE) return OCR_MAX_SIDE / long;
  if (long < OCR_MIN_SIDE) return Math.min(2, OCR_MIN_SIDE / long);
  return 1;
}
