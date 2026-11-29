"use client";

import { useState } from "react";
import { Segmented } from "@/components/ui/choice";
import { TextField, Toggle } from "@/components/ui/fields";
import { FileTool } from "@/components/tools/file-tool";
import { useTool } from "@/components/tools/tool-context";
import { formatNumber } from "@/i18n/format";
import { ToolError } from "@/tools/engine/errors";
import { isImage } from "@/tools/engine/files";
import { formPhoto, joinPhotoSignature } from "@/tools/engine/image-forms";
import { Num } from "./shared";

const IMG = { kind: "image" as const, accept: isImage, acceptAttr: "image/*" };

/** dd/mm/yyyy, the format most application forms print under the photo. */
const today = () => {
  const d = new Date();
  const p = (n: number) => String(n).padStart(2, "0");
  return `${p(d.getDate())}/${p(d.getMonth() + 1)}/${d.getFullYear()}`;
};

/* ================= Photo / signature for a form ================= */

export function ExamPhoto() {
  const { t, locale } = useTool();
  const e = t.examPhoto;
  const [kind, setKind] = useState<"photo" | "sign">("photo");
  const [w, setW] = useState<number | "">(200);
  const [h, setH] = useState<number | "">(230);
  const [minKB, setMinKB] = useState<number | "">(20);
  const [maxKB, setMaxKB] = useState<number | "">(50);
  const [focus, setFocus] = useState<"top" | "center">("top");
  const [caption, setCaption] = useState(false);
  const [name, setName] = useState("");
  const [date, setDate] = useState("");

  const pick = (k: "photo" | "sign") => {
    setKind(k);
    // starting points only; the form's own instructions decide
    if (k === "photo") {
      setW(200);
      setH(230);
      setMinKB(20);
      setMaxKB(50);
    } else {
      setW(140);
      setH(60);
      setMinKB(10);
      setMaxKB(20);
      setCaption(false);
    }
  };

  return (
    <FileTool
      {...IMG}
      multiple={false}
      run={async ([f]) => {
        if (w === "" || h === "") throw new ToolError("needSize");
        const r = await formPhoto(f, {
          width: w,
          height: h,
          minKB: minKB === "" ? 0 : minKB,
          maxKB: maxKB === "" ? 100000 : maxKB,
          focus,
          name: caption ? name : "",
          date: caption ? date || today() : "",
        });
        return [
          {
            ...r,
            note: `${formatNumber(locale, w)}×${formatNumber(locale, h)} px`,
          },
        ];
      }}
      options={
        <>
          <Segmented
            label={e.kind}
            value={kind}
            onChange={pick}
            options={[
              { value: "photo", label: e.photo },
              { value: "sign", label: e.sign },
            ]}
          />
          <div className="grid grid-cols-2 gap-3">
            <Num
              label={e.width}
              value={w}
              onChange={setW}
              min={20}
              max={4000}
              unit="px"
            />
            <Num
              label={e.height}
              value={h}
              onChange={setH}
              min={20}
              max={4000}
              unit="px"
            />
            <Num
              label={e.minKB}
              value={minKB}
              onChange={setMinKB}
              min={0}
              max={5000}
              unit="KB"
            />
            <Num
              label={e.maxKB}
              value={maxKB}
              onChange={setMaxKB}
              min={5}
              max={5000}
              unit="KB"
            />
          </div>
          <Segmented
            label={e.focus}
            value={focus}
            onChange={setFocus}
            options={[
              { value: "top", label: e.top },
              { value: "center", label: e.center },
            ]}
          />
          {kind === "photo" && (
            <>
              <Toggle
                label={e.caption}
                checked={caption}
                onChange={setCaption}
              />
              {caption && (
                <>
                  <TextField
                    label={e.name}
                    dir="auto"
                    value={name}
                    onChange={(ev) => setName(ev.target.value)}
                  />
                  <TextField
                    label={e.date}
                    dir="ltr"
                    placeholder={today()}
                    value={date}
                    onChange={(ev) => setDate(ev.target.value)}
                  />
                </>
              )}
            </>
          )}
          <p className="text-sm text-stone-500">{e.hint}</p>
        </>
      }
    />
  );
}

/* ================= Photo + signature in one image ================= */

export function PhotoSignature() {
  const { t, locale } = useTool();
  const p = t.photoSignature;
  const [w, setW] = useState<number | "">(300);
  const [maxKB, setMaxKB] = useState<number | "">(100);
  return (
    <FileTool
      {...IMG}
      multiple
      orderable
      min={2}
      run={async (files) => {
        if (files.length !== 2) throw new ToolError("needTwo");
        if (w === "") throw new ToolError("needSize");
        const r = await joinPhotoSignature(files[0], files[1], {
          width: w,
          maxKB: maxKB === "" ? 100000 : maxKB,
        });
        return [
          {
            blob: r.blob,
            name: r.name,
            note: `${formatNumber(locale, r.w)}×${formatNumber(locale, r.h)} px`,
          },
        ];
      }}
      options={
        <>
          <Num
            label={p.width}
            value={w}
            onChange={setW}
            min={50}
            max={3000}
            unit="px"
          />
          <Num
            label={p.maxKB}
            value={maxKB}
            onChange={setMaxKB}
            min={5}
            max={5000}
            unit="KB"
          />
          <p className="text-sm text-stone-500">{p.hint}</p>
        </>
      }
    />
  );
}
