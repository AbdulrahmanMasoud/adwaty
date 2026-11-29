"use client";

import { useState } from "react";
import { Choice } from "@/components/ui/choice";
import {
  NumberField,
  RangeField,
  TextField,
  Toggle,
} from "@/components/ui/fields";
import { FileTool } from "@/components/tools/file-tool";
import { useTool } from "@/components/tools/tool-context";
import { isImage, type ImageMime } from "@/tools/engine/files";
import { processImage } from "@/tools/engine/image-client";
import { watermarkImage } from "@/tools/engine/watermark";

const IMAGE_ACCEPT = "image/*";

/** Runs one job per file, in order, and collects the results. */
async function each<T>(files: File[], fn: (f: File) => Promise<T>) {
  const out: T[] = [];
  for (const f of files) out.push(await fn(f));
  return out;
}

export function CompressImage() {
  const { t } = useTool();
  const [quality, setQuality] = useState(70);
  const [format, setFormat] = useState<"auto" | "same" | ImageMime>("auto");
  const [maxSide, setMaxSide] = useState<"0" | "2560" | "1920" | "1280">("0");
  return (
    <FileTool
      kind="image"
      accept={isImage}
      acceptAttr={IMAGE_ACCEPT}
      multiple
      run={(files) =>
        each(files, (f) =>
          processImage(f, {
            op: "compress",
            quality,
            format,
            maxSide: Number(maxSide),
          }),
        )
      }
      options={
        <>
          <RangeField
            label={t.compress.quality}
            value={quality}
            onChange={setQuality}
            min={10}
            max={95}
          />
          <Choice
            label={t.compress.format}
            value={format}
            onChange={setFormat}
            options={[
              { value: "auto", label: t.compress.formatAuto },
              { value: "same", label: t.compress.formatSame },
              { value: "image/webp", label: "WebP" },
              { value: "image/jpeg", label: "JPG" },
            ]}
          />
          <Choice
            label={t.compress.maxSide}
            value={maxSide}
            onChange={setMaxSide}
            options={[
              { value: "0", label: t.compress.noResize },
              { value: "2560", label: "2560px" },
              { value: "1920", label: "1920px" },
              { value: "1280", label: "1280px" },
            ]}
          />
        </>
      }
    />
  );
}

export function ResizeImage() {
  const { t, ui } = useTool();
  const [mode, setMode] = useState<"px" | "pct">("px");
  const [width, setWidth] = useState<number | "">(1080);
  const [height, setHeight] = useState<number | "">("");
  const [percent, setPercent] = useState<number | "">(50);
  const [keep, setKeep] = useState(true);
  return (
    <FileTool
      kind="image"
      accept={isImage}
      acceptAttr={IMAGE_ACCEPT}
      multiple
      run={(files) =>
        each(files, (f) =>
          processImage(f, {
            op: "resize",
            mode,
            width,
            height,
            percent: Number(percent) || 100,
            keep,
          }),
        )
      }
      options={
        <>
          <Choice
            label={t.resize.mode}
            value={mode}
            onChange={setMode}
            options={[
              { value: "px", label: t.resize.px },
              { value: "pct", label: t.resize.pct },
            ]}
          />
          {mode === "px" ? (
            <>
              <NumberField
                label={t.resize.width}
                value={width}
                onChange={setWidth}
                step={10}
                min={1}
                unit="px"
                incLabel={ui.increase}
                decLabel={ui.decrease}
              />
              <NumberField
                label={t.resize.height}
                value={height}
                onChange={setHeight}
                step={10}
                min={1}
                unit="px"
                placeholder={t.resize.auto}
                incLabel={ui.increase}
                decLabel={ui.decrease}
              />
              <Toggle label={t.resize.keep} checked={keep} onChange={setKeep} />
            </>
          ) : (
            <NumberField
              label={t.resize.percent}
              value={percent}
              onChange={setPercent}
              step={5}
              min={1}
              max={1000}
              unit="%"
              incLabel={ui.increase}
              decLabel={ui.decrease}
            />
          )}
        </>
      }
    />
  );
}

export function CropImage() {
  const { t } = useTool();
  const [ratio, setRatio] = useState("1:1");
  const [position, setPosition] = useState<"center" | "start" | "end">(
    "center",
  );
  return (
    <FileTool
      kind="image"
      accept={isImage}
      acceptAttr={IMAGE_ACCEPT}
      multiple
      run={(files) =>
        each(files, (f) => processImage(f, { op: "crop", ratio, position }))
      }
      options={
        <>
          <Choice
            label={t.crop.ratio}
            value={ratio}
            onChange={setRatio}
            options={[
              { value: "1:1", label: t.crop.square },
              { value: "4:5", label: t.crop.portrait },
              { value: "9:16", label: t.crop.story },
              { value: "16:9", label: t.crop.wide },
              { value: "3:2", label: t.crop.photo },
            ]}
          />
          <Choice
            label={t.crop.position}
            value={position}
            onChange={setPosition}
            options={[
              { value: "center", label: t.crop.center },
              { value: "start", label: t.crop.start },
              { value: "end", label: t.crop.end },
            ]}
          />
        </>
      }
    />
  );
}

export function Watermark() {
  const { t, rtl } = useTool();
  const [text, setText] = useState("© Adwaty");
  const [position, setPosition] = useState<"corner" | "center" | "tile">(
    "corner",
  );
  const [opacity, setOpacity] = useState(50);
  const [color, setColor] = useState("#ffffff");
  return (
    <FileTool
      kind="image"
      accept={isImage}
      acceptAttr={IMAGE_ACCEPT}
      multiple
      run={(files) =>
        each(files, (f) =>
          watermarkImage(f, { text, position, opacity, color, rtl }),
        )
      }
      options={
        <>
          <TextField
            label={t.watermark.text}
            value={text}
            onChange={(e) => setText(e.target.value)}
          />
          <Choice
            label={t.watermark.position}
            value={position}
            onChange={setPosition}
            options={[
              { value: "corner", label: t.watermark.corner },
              { value: "center", label: t.watermark.center },
              { value: "tile", label: t.watermark.tile },
            ]}
          />
          <RangeField
            label={t.watermark.opacity}
            value={opacity}
            onChange={setOpacity}
            min={10}
            max={100}
          />
          <Choice
            label={t.watermark.color}
            value={color}
            onChange={setColor}
            options={[
              { value: "#ffffff", label: t.watermark.white },
              { value: "#000000", label: t.watermark.black },
              { value: "#ff5a36", label: t.watermark.orange },
            ]}
          />
        </>
      }
    />
  );
}

export function ConvertImage() {
  const { t } = useTool();
  const [to, setTo] = useState<ImageMime>("image/jpeg");
  const [quality, setQuality] = useState(90);
  return (
    <FileTool
      kind="image"
      accept={isImage}
      acceptAttr={IMAGE_ACCEPT}
      multiple
      run={(files) =>
        each(files, (f) => processImage(f, { op: "convert", to, quality }))
      }
      options={
        <>
          <Choice
            label={t.convert.to}
            value={to}
            onChange={setTo}
            options={[
              { value: "image/jpeg", label: "JPG" },
              { value: "image/png", label: "PNG" },
              { value: "image/webp", label: "WebP" },
            ]}
          />
          {to !== "image/png" && (
            <RangeField
              label={t.convert.quality}
              value={quality}
              onChange={setQuality}
              min={10}
              max={95}
            />
          )}
        </>
      }
    />
  );
}
