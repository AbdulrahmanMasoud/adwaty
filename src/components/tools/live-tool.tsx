"use client";

import dynamic from "next/dynamic";
import type { ComponentType } from "react";
import type { Dictionary } from "@/i18n/server";
import type { Locale } from "@/i18n/locales";
import { ToolProvider } from "./tool-context";

const img = () => import("@/tools/live/image-tools");
const pdf = () => import("@/tools/live/pdf-tools");
const txt = () => import("@/tools/live/text-tools");
const calc = () => import("@/tools/live/calc-tools");
const arb = () => import("@/tools/live/arabic-tools");
const dev = () => import("@/tools/live/dev-tools");
const pdfe = () => import("@/tools/live/pdf-edit-tools");
const studio = () => import("@/tools/live/image-studio");
const pdfr = () => import("@/tools/live/pdf-read-tools");
const media = () => import("@/tools/live/media-tools");
const lay = () => import("@/tools/live/pdf-layout-tools");
const docs = () => import("@/tools/live/doc-tools");
const form = () => import("@/tools/live/form-photo-tools");
const imx = () => import("@/tools/live/image-more-tools");
const heic = () => import("@/tools/live/heic-tool");
const calc2 = () => import("@/tools/live/calc-more-tools");
const dev2 = () => import("@/tools/live/dev-more-tools");
const daily = () => import("@/tools/live/daily-tools");
const txt2 = () => import("@/tools/live/text-more-tools");
const aud2 = () => import("@/tools/live/audio-more-tools");
const idp = () => import("@/tools/live/id-pay-tools");
const labor = () => import("@/tools/live/labor-tools");
const passport = () => import("@/tools/live/passport-photo");
const ocr = () => import("@/tools/live/ocr-tool");
const removeBg = () => import("@/tools/live/remove-bg-tool");
const office = () => import("@/tools/live/office-tools");
const video = () => import("@/tools/live/video-tools");
const islamic = () => import("@/tools/live/islamic-tools");
const salary = () => import("@/tools/live/salary-tools");

/** Each tool's UI is its own chunk, loaded only on its page. */
const COMPONENTS: Record<string, ComponentType> = {
  "compress-image": dynamic(() => img().then((m) => m.CompressImage)),
  "resize-image": dynamic(() => img().then((m) => m.ResizeImage)),
  "crop-image": dynamic(() => img().then((m) => m.CropImage)),
  watermark: dynamic(() => img().then((m) => m.Watermark)),
  "convert-image": dynamic(() => img().then((m) => m.ConvertImage)),
  "images-to-pdf": dynamic(() => pdf().then((m) => m.ImagesToPdf)),
  "merge-pdf": dynamic(() => pdf().then((m) => m.MergePdf)),
  "split-pdf": dynamic(() => pdf().then((m) => m.SplitPdf)),
  qr: dynamic(() => txt().then((m) => m.QrTool)),
  json: dynamic(() => txt().then((m) => m.JsonTool)),
  base64: dynamic(() => txt().then((m) => m.Base64Tool)),
  "word-count": dynamic(() => txt().then((m) => m.WordCount)),
  password: dynamic(() => txt().then((m) => m.PasswordTool)),
  age: dynamic(() => calc().then((m) => m.AgeCalc)),
  "date-diff": dynamic(() => calc().then((m) => m.DateDiff)),
  percent: dynamic(() => calc().then((m) => m.PercentCalc)),
  discount: dynamic(() => calc().then((m) => m.DiscountCalc)),
  vat: dynamic(() => calc().then((m) => m.VatCalc)),
  loan: dynamic(() => calc().then((m) => m.LoanCalc)),
  bmi: dynamic(() => calc().then((m) => m.BmiCalc)),
  units: dynamic(() => calc().then((m) => m.UnitConverter)),
  gpa: dynamic(() => calc().then((m) => m.GpaCalc)),
  timer: dynamic(() => calc().then((m) => m.TimerTool)),
  "arabic-numbers": dynamic(() => arb().then((m) => m.ArabicNumbers)),
  "remove-tashkeel": dynamic(() => arb().then((m) => m.RemoveTashkeel)),
  tafqit: dynamic(() => arb().then((m) => m.Tafqit)),
  "hijri-converter": dynamic(() => arb().then((m) => m.HijriConverter)),
  "text-diff": dynamic(() => arb().then((m) => m.TextDiff)),
  "case-converter": dynamic(() => arb().then((m) => m.CaseConverter)),
  "remove-duplicates": dynamic(() => arb().then((m) => m.RemoveDuplicates)),
  "lorem-arabic": dynamic(() => arb().then((m) => m.LoremArabic)),
  "arabic-keyboard": dynamic(() => arb().then((m) => m.ArabicKeyboard)),
  "url-encode": dynamic(() => dev().then((m) => m.UrlEncode)),
  "whatsapp-link": dynamic(() => dev().then((m) => m.WhatsappLink)),
  utm: dynamic(() => dev().then((m) => m.UtmBuilder)),
  "meta-tags": dynamic(() => dev().then((m) => m.MetaTags)),
  uuid: dynamic(() => dev().then((m) => m.UuidTool)),
  hash: dynamic(() => dev().then((m) => m.HashTool)),
  "color-converter": dynamic(() => dev().then((m) => m.ColorConverter)),
  "code-beautify": dynamic(() => dev().then((m) => m.CodeBeautify)),
  minify: dynamic(() => dev().then((m) => m.MinifyTool)),
  regex: dynamic(() => dev().then((m) => m.RegexTester)),
  jwt: dynamic(() => dev().then((m) => m.JwtDecoder)),
  "csv-json": dynamic(() => dev().then((m) => m.CsvJson)),
  "qr-reader": dynamic(() => dev().then((m) => m.QrReader)),
  barcode: dynamic(() => dev().then((m) => m.BarcodeTool)),
  "rotate-pdf": dynamic(() => pdfe().then((m) => m.RotatePdf)),
  "delete-pages": dynamic(() => pdfe().then((m) => m.DeletePages)),
  "page-numbers": dynamic(() => pdfe().then((m) => m.PageNumbers)),
  "watermark-pdf": dynamic(() => pdfe().then((m) => m.WatermarkPdf)),
  "crop-pdf": dynamic(() => pdfe().then((m) => m.CropPdf)),
  "flatten-pdf": dynamic(() => pdfe().then((m) => m.FlattenPdf)),
  "pdf-metadata": dynamic(() => pdfe().then((m) => m.PdfMetadata)),
  "sign-pdf": dynamic(() => pdfe().then((m) => m.SignPdf)),
  "compress-to-size": dynamic(() => studio().then((m) => m.CompressToSize)),
  "rotate-image": dynamic(() => studio().then((m) => m.RotateImage)),
  "photo-editor": dynamic(() => studio().then((m) => m.PhotoEditor)),
  grayscale: dynamic(() => studio().then((m) => m.Grayscale)),
  "image-border": dynamic(() => studio().then((m) => m.ImageBorder)),
  "remove-exif": dynamic(() => studio().then((m) => m.RemoveExif)),
  collage: dynamic(() => studio().then((m) => m.Collage)),
  meme: dynamic(() => studio().then((m) => m.Meme)),
  "screenshot-mockup": dynamic(() => studio().then((m) => m.ScreenshotMockup)),
  "color-picker": dynamic(() => studio().then((m) => m.ColorPicker)),
  favicon: dynamic(() => studio().then((m) => m.Favicon)),
  "svg-to-png": dynamic(() => studio().then((m) => m.SvgToPng)),
  "pdf-to-text": dynamic(() => pdfr().then((m) => m.PdfToText)),
  "pdf-to-images": dynamic(() => pdfr().then((m) => m.PdfToImages)),
  "reorder-pdf": dynamic(() => pdfr().then((m) => m.ReorderPdf)),
  "pdf-extract-images": dynamic(() => pdfr().then((m) => m.PdfExtractImages)),
  "csv-to-excel": dynamic(() => pdfr().then((m) => m.CsvToExcel)),
  "trim-audio": dynamic(() => media().then((m) => m.TrimAudio)),
  "merge-audio": dynamic(() => media().then((m) => m.MergeAudio)),
  "voice-recorder": dynamic(() => media().then((m) => m.VoiceRecorder)),
  "screen-recorder": dynamic(() => media().then((m) => m.ScreenRecorder)),
  "compress-pdf-size": dynamic(() => lay().then((m) => m.CompressPdfSize)),
  "split-pdf-size": dynamic(() => lay().then((m) => m.SplitPdfSize)),
  "pdf-grayscale": dynamic(() => lay().then((m) => m.PdfGrayscale)),
  "invert-pdf": dynamic(() => lay().then((m) => m.InvertPdf)),
  "resize-pdf": dynamic(() => lay().then((m) => m.ResizePdf)),
  "n-up-pdf": dynamic(() => lay().then((m) => m.NUpPdf)),
  "pdf-booklet": dynamic(() => lay().then((m) => m.PdfBooklet)),
  "split-scan-pages": dynamic(() => lay().then((m) => m.SplitScanPages)),
  "redact-pdf": dynamic(() => lay().then((m) => m.RedactPdf)),
  "fill-pdf": dynamic(() => lay().then((m) => m.FillPdf)),
  "compare-pdf": dynamic(() => lay().then((m) => m.ComparePdf)),
  "text-to-pdf": dynamic(() => docs().then((m) => m.TextToPdf)),
  "markdown-to-pdf": dynamic(() => docs().then((m) => m.MarkdownToPdf)),
  "exam-photo": dynamic(() => form().then((m) => m.ExamPhoto)),
  "photo-signature": dynamic(() => form().then((m) => m.PhotoSignature)),
  "image-splitter": dynamic(() => imx().then((m) => m.ImageSplitter)),
  "blur-image": dynamic(() => imx().then((m) => m.BlurImage)),
  "text-on-image": dynamic(() => imx().then((m) => m.TextOnImage)),
  "sharpen-image": dynamic(() => imx().then((m) => m.SharpenImage)),
  "profile-photo": dynamic(() => imx().then((m) => m.ProfilePhoto)),
  "gif-maker": dynamic(() => imx().then((m) => m.GifMaker)),
  "chart-maker": dynamic(() => imx().then((m) => m.ChartMaker)),
  "heic-to-jpg": dynamic(() => heic().then((m) => m.HeicToJpg)),
  "time-card": dynamic(() => calc2().then((m) => m.TimeCard)),
  mortgage: dynamic(() => calc2().then((m) => m.Mortgage)),
  sip: dynamic(() => calc2().then((m) => m.Sip)),
  savings: dynamic(() => calc2().then((m) => m.Savings)),
  "profit-margin": dynamic(() => calc2().then((m) => m.ProfitMargin)),
  roi: dynamic(() => calc2().then((m) => m.Roi)),
  "bill-split": dynamic(() => calc2().then((m) => m.BillSplit)),
  "fuel-cost": dynamic(() => calc2().then((m) => m.FuelCost)),
  paint: dynamic(() => calc2().then((m) => m.PaintCalc)),
  tiles: dynamic(() => calc2().then((m) => m.TilesCalc)),
  "date-add": dynamic(() => calc2().then((m) => m.DateAdd)),
  "gold-calc": dynamic(() => calc2().then((m) => m.GoldCalc)),
  "deposit-calc": dynamic(() => calc2().then((m) => m.DepositCalc)),
  zakat: dynamic(() => calc2().then((m) => m.ZakatCalc)),
  pregnancy: dynamic(() => calc2().then((m) => m.PregnancyCalc)),
  ovulation: dynamic(() => calc2().then((m) => m.OvulationCalc)),
  calories: dynamic(() => calc2().then((m) => m.CaloriesCalc)),
  "water-intake": dynamic(() => calc2().then((m) => m.WaterIntake)),
  "unix-time": dynamic(() => dev2().then((m) => m.UnixTime)),
  "xml-json": dynamic(() => dev2().then((m) => m.XmlJson)),
  "yaml-json": dynamic(() => dev2().then((m) => m.YamlJson)),
  "split-csv": dynamic(() => dev2().then((m) => m.SplitCsv)),
  "number-base": dynamic(() => dev2().then((m) => m.NumberBase)),
  "markdown-editor": dynamic(() => dev2().then((m) => m.MarkdownEditor)),
  "name-picker": dynamic(() => daily().then((m) => m.NamePicker)),
  "random-number": dynamic(() => daily().then((m) => m.RandomNumber)),
  "time-zones": dynamic(() => daily().then((m) => m.TimeZones)),
  "hijri-calendar": dynamic(() => daily().then((m) => m.HijriCalendar)),
  qibla: dynamic(() => daily().then((m) => m.Qibla)),
  "franco-to-arabic": dynamic(() => txt2().then((m) => m.FrancoToArabic)),
  "text-to-speech": dynamic(() => txt2().then((m) => m.TextToSpeech)),
  "audio-volume": dynamic(() => aud2().then((m) => m.AudioVolume)),
  "audio-speed": dynamic(() => aud2().then((m) => m.AudioSpeed)),
  "webcam-recorder": dynamic(() => aud2().then((m) => m.WebcamRecorder)),
  "cpf-cnpj": dynamic(() => idp().then((m) => m.CpfCnpj)),
  "curp-validator": dynamic(() => idp().then((m) => m.CurpValidator)),
  "dni-nie": dynamic(() => idp().then((m) => m.DniNie)),
  "pix-qr": dynamic(() => idp().then((m) => m.PixQr)),
  "upi-qr": dynamic(() => idp().then((m) => m.UpiQr)),
  "my-ip": dynamic(() => idp().then((m) => m.MyIp)),
  "egypt-national-id": dynamic(() => idp().then((m) => m.EgyptNationalId)),
  "uae-gratuity": dynamic(() => labor().then((m) => m.UaeGratuity)),
  "ksa-end-of-service": dynamic(() => labor().then((m) => m.SaudiEndOfService)),
  aguinaldo: dynamic(() => labor().then((m) => m.Aguinaldo)),
  "thr-calc": dynamic(() => labor().then((m) => m.ThrCalc)),
  "passport-photo": dynamic(() => passport().then((m) => m.PassportPhoto)),
  ocr: dynamic(() => ocr().then((m) => m.OcrTool)),
  "remove-bg": dynamic(() => removeBg().then((m) => m.RemoveBg)),
  "word-to-pdf": dynamic(() => office().then((m) => m.WordToPdf)),
  "excel-to-pdf": dynamic(() => office().then((m) => m.ExcelToPdf)),
  "ppt-to-pdf": dynamic(() => office().then((m) => m.PptToPdf)),
  "compress-video": dynamic(() => video().then((m) => m.CompressVideo)),
  "trim-video": dynamic(() => video().then((m) => m.TrimVideo)),
  "video-to-gif": dynamic(() => video().then((m) => m.VideoToGif)),
  "convert-video": dynamic(() => video().then((m) => m.ConvertVideo)),
  "mute-video": dynamic(() => video().then((m) => m.MuteVideo)),
  "video-to-mp3": dynamic(() => video().then((m) => m.VideoToMp3)),
  "egypt-salary": dynamic(() => salary().then((m) => m.EgyptSalary)),
  "uk-salary": dynamic(() => salary().then((m) => m.UkSalary)),
  "india-salary": dynamic(() => salary().then((m) => m.IndiaSalary)),
  "saudi-salary": dynamic(() => salary().then((m) => m.SaudiSalary)),
  "brazil-salary": dynamic(() => salary().then((m) => m.BrazilSalary)),
  "mexico-salary": dynamic(() => salary().then((m) => m.MexicoSalary)),
  "spain-salary": dynamic(() => salary().then((m) => m.SpainSalary)),
  "indonesia-salary": dynamic(() => salary().then((m) => m.IndonesiaSalary)),
  "prayer-times": dynamic(() => islamic().then((m) => m.PrayerTimesTool)),
  "ramadan-countdown": dynamic(() => islamic().then((m) => m.RamadanCountdown)),
};

export const hasLiveComponent = (id: string) => id in COMPONENTS;

export function LiveTool({
  id,
  t,
  ui,
  locale,
  rtl,
}: {
  id: string;
  t: Dictionary["toolUi"];
  ui: Dictionary["ui"];
  locale: Locale;
  rtl: boolean;
}) {
  const Tool = COMPONENTS[id];
  if (!Tool) return null;
  return (
    <ToolProvider value={{ t, ui, locale, rtl }}>
      <Tool />
    </ToolProvider>
  );
}
