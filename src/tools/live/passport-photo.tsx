"use client";

import { useEffect, useRef, useState } from "react";
import { Choice, Segmented } from "@/components/ui/choice";
import { RangeField, Toggle } from "@/components/ui/fields";
import { AlertBox } from "@/components/ui/toast";
import { errorMessage } from "@/components/tools/tool-context";
import { FileTool } from "@/components/tools/file-tool";
import { useTool } from "@/components/tools/tool-context";
import { fill, formatDecimal, formatNumber, intlLocale } from "@/i18n/format";
import { baseName, isImage } from "@/tools/engine/files";
import { cutout, fetchMask } from "@/tools/engine/cutout";
import { ToolError, toToolError } from "@/tools/engine/errors";
import { decode } from "@/tools/engine/image-edit";
import {
  drawGuides,
  framePhoto,
  jpegAtDpi,
  PAPERS,
  photoSpecs,
  photoSheet,
  type View,
} from "@/tools/engine/passport";
import { Stage, useBitmap, useFirstFile } from "./image-stage";

const IMG = { kind: "image" as const, accept: isImage, acceptAttr: "image/*" };
const PRINT_DPI = 600;
/** what "white" and "light" backgrounds are filled with */
const BG_FILL = { white: "#ffffff", light: "#eeeeee" } as const;

/**
 * The photo with its background swapped for the spec's colour. The mask is
 * fetched once per file; switching country only re-composes on the device.
 */
function useCleanBackground(
  file: File | undefined,
  bmp: ImageBitmap | null,
  on: boolean,
  fill: string,
) {
  const [mask, setMask] = useState<{ file: File; bmp: ImageBitmap } | null>(
    null,
  );
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<unknown>(null);
  const [clean, setClean] = useState<ImageBitmap | null>(null);
  const ready = mask && mask.file === file ? mask.bmp : null;

  useEffect(() => {
    if (!on || !bmp || !file || ready) return;
    let cancelled = false;
    // a request starts here; its result arrives later
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setBusy(true);
    setError(null);
    fetchMask(bmp)
      .then((m) => {
        if (cancelled) return m.close();
        setMask((old) => (old?.bmp.close(), { file, bmp: m }));
      })
      .catch((e) => !cancelled && setError(e))
      .finally(() => !cancelled && setBusy(false));
    return () => {
      cancelled = true;
    };
  }, [on, bmp, file, ready]);

  useEffect(() => {
    if (!on || !bmp || !ready) return;
    let made: ImageBitmap | null = null;
    let cancelled = false;
    const c = cutout(bmp, ready, fill);
    createImageBitmap(c).then((b) => {
      c.width = c.height = 0;
      if (cancelled) return b.close();
      made = b;
      setClean(b);
    });
    return () => {
      cancelled = true;
      setClean(null);
      made?.close();
    };
  }, [on, bmp, ready, fill]);

  return { clean: on ? clean : null, busy: on && busy, error: on && error };
}

export function PassportPhoto() {
  const { t, locale } = useTool();
  const p = t.passportPhoto;
  const [file, onFilesChange] = useFirstFile();
  const bmp = useBitmap(file);
  const [id, setId] = useState(locale === "ar" ? "eg" : "us");
  const [swapBg, setSwapBg] = useState(false);
  const [paper, setPaper] = useState<keyof typeof PAPERS>("4x6");
  const [v, setV] = useState<View>({ zoom: 1, ox: 0, oy: -0.3, rotate: 0 });
  const drag = useRef<{ x: number; y: number; ox: number; oy: number } | null>(
    null,
  );
  const specs = photoSpecs();
  const spec = specs.find((s) => s.id === id) ?? specs[0];
  const regions = new Intl.DisplayNames([intlLocale(locale)], {
    type: "region",
  });
  const label = (sid: string) =>
    sid === "schengen"
      ? p.schengen
      : `${regions.of(sid.toUpperCase()) ?? sid} · ${p.docs[sid as "us"]}`;
  const mm = (n: number) => formatDecimal(locale, n, 1);
  const bg = useCleanBackground(file, bmp, swapBg, BG_FILL[spec.bg]);
  // the photo every frame is cut from: cleaned when asked and ready
  const source = bg.clean ?? bmp;

  return (
    <FileTool
      {...IMG}
      multiple={false}
      onFilesChange={onFilesChange}
      run={async ([f]) => {
        // still cutting (a second or two) or it failed: don't print the old background
        if (swapBg && !bg.clean)
          throw bg.error ? toToolError(bg.error) : new ToolError("serverBusy");
        const own = bg.clean ? null : await decode(f);
        const src = bg.clean ?? own!;
        const k = PRINT_DPI / 25.4;
        const photo = framePhoto(src, spec, v, k);
        const digital = spec.px ? framePhoto(src, spec, v, 0, spec.px) : null;
        own?.close();
        const sheet = photoSheet(photo, spec, paper);
        const name = baseName(f.name);
        const out = digital ?? photo;
        const results = [
          {
            blob: await jpegAtDpi(out, Math.round(out.width / (spec.w / 25.4))),
            name: `${name}-${spec.id}-photo.jpg`,
            before: f.size,
            note: `${formatNumber(locale, out.width)}×${formatNumber(locale, out.height)} px · ${mm(spec.w)}×${mm(spec.h)} ${p.mm}`,
          },
          {
            blob: await jpegAtDpi(sheet.canvas, 300),
            name: `${name}-${spec.id}-${paper}-sheet.jpg`,
            before: f.size,
            note: fill(p.sheetNote, {
              n: formatNumber(locale, sheet.count),
              paper: p.papers[paper],
            }),
          },
        ];
        photo.width = photo.height = 0;
        return results;
      }}
      preview={
        bmp &&
        source && (
          <div className="space-y-2">
            <Stage
              cursor="move"
              deps={[source, v, id]}
              draw={() => {
                const c = framePhoto(source, spec, v, 360 / spec.h);
                drawGuides(c, spec);
                return c;
              }}
              onPoint={{
                down: (pt) => (drag.current = { ...pt, ox: v.ox, oy: v.oy }),
                move: (pt) => {
                  const d = drag.current;
                  if (!d) return;
                  // keep the photo under the finger: the pan is a share of the spare room
                  const cover =
                    Math.max(spec.w / bmp.width, spec.h / bmp.height) * v.zoom;
                  const sx = (bmp.width * cover - spec.w) / 2;
                  const sy = (bmp.height * cover - spec.h) / 2;
                  const clamp = (n: number) => Math.max(-1, Math.min(1, n));
                  setV((o) => ({
                    ...o,
                    ox: sx > 0 ? clamp(d.ox - ((pt.x - d.x) * spec.w) / sx) : 0,
                    oy: sy > 0 ? clamp(d.oy - ((pt.y - d.y) * spec.h) / sy) : 0,
                  }));
                },
                up: () => (drag.current = null),
              }}
            />
            <p className="text-sm text-stone-500">{p.guideHint}</p>
          </div>
        )
      }
      options={
        <>
          <Choice
            label={p.country}
            value={id}
            onChange={setId}
            options={specs.map((s) => ({
              value: s.id,
              label: label(s.id),
            }))}
          />
          <dl className="grid grid-cols-2 gap-2 rounded-2xl bg-stone-50 p-3 text-sm">
            <dt className="text-stone-500">{p.size}</dt>
            <dd dir="ltr" className="text-end font-bold">
              {mm(spec.w)} × {mm(spec.h)} {p.mm}
            </dd>
            <dt className="text-stone-500">{p.head}</dt>
            <dd className="text-end font-bold">
              <bdi dir="ltr">
                {mm(spec.head[0])}–{mm(spec.head[1])} {p.mm}
              </bdi>
              {!spec.headOfficial && (
                <span className="block text-xs font-normal text-stone-500">
                  {p.guideOnly}
                </span>
              )}
            </dd>
            <dt className="text-stone-500">{p.background}</dt>
            <dd className="text-end font-bold">{p.bgs[spec.bg]}</dd>
            {spec.px && (
              <>
                <dt className="text-stone-500">{p.digital}</dt>
                <dd dir="ltr" className="text-end font-bold">
                  {spec.px[0]}×{spec.px[1]} px
                </dd>
              </>
            )}
          </dl>
          <Toggle label={p.swapBg} checked={swapBg} onChange={setSwapBg} />
          {bg.busy && (
            <p role="status" className="text-sm text-stone-500">
              {p.swapBgBusy}
            </p>
          )}
          {bg.error && (
            <AlertBox
              kind="warn"
              title={p.swapBgFail}
              message={errorMessage(t, toToolError(bg.error))}
            />
          )}
          <RangeField
            label={p.zoom}
            value={Math.round(v.zoom * 100)}
            onChange={(z) => setV((o) => ({ ...o, zoom: z / 100 }))}
            min={100}
            max={400}
            unit="%"
          />
          <RangeField
            label={p.rotate}
            value={v.rotate}
            onChange={(r) => setV((o) => ({ ...o, rotate: r }))}
            min={-15}
            max={15}
            step={0.5}
            unit="°"
          />
          <Segmented
            label={p.paper}
            value={paper}
            onChange={setPaper}
            options={(["4x6", "a4"] as const).map((k) => ({
              value: k,
              label: p.papers[k],
            }))}
          />
          <p className="text-sm text-stone-500">{p.hint}</p>
        </>
      }
    />
  );
}
