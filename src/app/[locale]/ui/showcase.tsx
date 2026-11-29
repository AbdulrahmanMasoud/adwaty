"use client";

import { useState } from "react";
import type { Dictionary } from "@/i18n/server";
import { Choice } from "@/components/ui/choice";
import {
  ColorField,
  NumberField,
  RangeField,
  TextArea,
  TextField,
  Toggle,
} from "@/components/ui/fields";
import { AlertBox, useToast } from "@/components/ui/toast";
import {
  ClockAnim,
  ProcessAnim,
  SearchEmptyAnim,
  StatusIcon,
  UploadAnim,
  type StatusKind,
} from "@/components/ui/animated-icons";

type Props = { t: Dictionary["showcase"]; ui: Dictionary["ui"] };

export function Showcase({ t, ui }: Props) {
  const toast = useToast();
  const [quality, setQuality] = useState(70);
  const [width, setWidth] = useState<number | "">(1080);
  const [keep, setKeep] = useState(true);
  const [fmt, setFmt] = useState<"jpg" | "png" | "webp">("webp");
  const [fit, setFit] = useState<"a4" | "image">("a4");
  const [ratio, setRatio] = useState<"1:1" | "4:5" | "9:16" | "16:9">("1:1");
  const [color, setColor] = useState("#1C1917");

  const kinds: { kind: StatusKind; title: string; message: string }[] = [
    { kind: "success", title: t.success, message: t.successMsg },
    { kind: "error", title: t.error, message: t.errorMsg },
    { kind: "warn", title: t.warn, message: t.warnMsg },
    { kind: "info", title: t.info, message: t.infoMsg },
  ];

  return (
    <div className="mt-8 grid items-start gap-5 lg:grid-cols-2">
      <section className="space-y-5 rounded-3xl border border-stone-200 bg-white p-5">
        <RangeField
          label={t.quality}
          value={quality}
          onChange={setQuality}
          min={10}
          max={95}
        />
        <NumberField
          label={t.width}
          value={width}
          onChange={setWidth}
          step={10}
          min={1}
          unit="px"
          incLabel={ui.increase}
          decLabel={ui.decrease}
        />
        <Toggle label={t.keepRatio} checked={keep} onChange={setKeep} />
        <Choice
          label={t.format}
          value={fmt}
          onChange={setFmt}
          options={[
            { value: "jpg", label: "JPG" },
            { value: "png", label: "PNG" },
            { value: "webp", label: "WebP" },
          ]}
        />
        <Choice
          label={t.fit}
          value={fit}
          onChange={setFit}
          options={[
            { value: "a4", label: t.fitA4 },
            { value: "image", label: t.fitImage },
          ]}
        />
        <Choice
          label={t.ratio}
          value={ratio}
          onChange={setRatio}
          options={[
            { value: "1:1", label: t.ratioSquare },
            { value: "4:5", label: t.ratioPortrait },
            { value: "9:16", label: t.ratioStory },
            { value: "16:9", label: t.ratioWide },
          ]}
        />
      </section>

      <section className="space-y-5 rounded-3xl border border-stone-200 bg-white p-5">
        <TextField label={t.text} defaultValue="© Adwaty" />
        <ColorField label={t.color} value={color} onChange={setColor} />
        <TextArea label={t.notes} rows={4} />
        <h2 className="pt-2 font-display text-lg font-bold">{t.toasts}</h2>
        <div className="flex flex-wrap gap-2">
          {kinds.map((k) => (
            <button
              key={k.kind}
              type="button"
              onClick={() => toast(k)}
              className="inline-flex h-11 items-center gap-2 rounded-full border-2 border-stone-200 bg-white px-4 font-bold hover:border-ink"
            >
              <StatusIcon kind={k.kind} />
              {k.title}
            </button>
          ))}
        </div>
        <AlertBox kind="error" title={t.error} message={t.errorMsg} />
      </section>

      <section className="rounded-3xl border border-stone-200 bg-white p-5 lg:col-span-2">
        <h2 className="font-display text-lg font-bold">{t.animations}</h2>
        <div className="mt-4 flex flex-wrap items-center gap-6 text-teal-600">
          <span className="dropzone grid size-20 place-items-center rounded-3xl bg-teal-50">
            <UploadAnim />
          </span>
          <span className="grid size-20 place-items-center rounded-3xl bg-orange-50">
            <ProcessAnim />
          </span>
          <ClockAnim />
          <span className="text-stone-400">
            <SearchEmptyAnim />
          </span>
        </div>
      </section>
    </div>
  );
}
