"use client";

import dynamic from "next/dynamic";
import type { ComponentType } from "react";
import type { Dictionary } from "@/i18n/server";
import type { Locale } from "@/i18n/locales";
import { ToolProvider } from "./tool-context";

const img = () => import("@/tools/live/image-tools");
const pdf = () => import("@/tools/live/pdf-tools");
const txt = () => import("@/tools/live/text-tools");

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
