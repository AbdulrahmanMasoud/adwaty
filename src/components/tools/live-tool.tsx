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
