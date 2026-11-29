"use client";

import { ToolError } from "./errors";
import { baseName } from "./files";

const pdfLib = () => import("pdf-lib");

export type FormField =
  | {
      kind: "text";
      name: string;
      page: number;
      value: string;
      multiline: boolean;
      max?: number;
    }
  | { kind: "check"; name: string; page: number; value: boolean }
  | {
      kind: "choice";
      name: string;
      page: number;
      value: string;
      options: string[];
    }
  | {
      kind: "radio";
      name: string;
      page: number;
      value: string;
      options: string[];
    };

export type FormValues = Record<string, string | boolean>;

async function load(file: File) {
  const { PDFDocument } = await pdfLib();
  try {
    return await PDFDocument.load(await file.arrayBuffer(), {
      updateMetadata: false,
    });
  } catch {
    throw new ToolError("encrypted", { name: file.name });
  }
}

/** The fillable fields, with the page each one sits on (1-based, 0 = unknown). */
export async function readFields(file: File): Promise<FormField[]> {
  const lib = await pdfLib();
  const doc = await load(file);
  const pages = doc.getPages();
  const pageOf = (field: import("pdf-lib").PDFField) => {
    const w = field.acroField.getWidgets()[0];
    const ref = w?.P();
    if (!ref) {
      // find the page whose annotations hold this widget
      for (const [i, p] of pages.entries()) {
        const annots = p.node.Annots();
        if (!annots) continue;
        for (let k = 0; k < annots.size(); k++)
          if (doc.context.lookup(annots.get(k)) === w?.dict) return i + 1;
      }
      return 0;
    }
    const i = pages.findIndex((p) => p.ref === ref);
    return i + 1;
  };
  let fields: import("pdf-lib").PDFField[] = [];
  try {
    fields = doc.getForm().getFields();
  } catch {
    fields = [];
  }
  const out: FormField[] = [];
  for (const f of fields) {
    const name = f.getName();
    const page = pageOf(f);
    if (f instanceof lib.PDFTextField) {
      if (f.isReadOnly()) continue;
      out.push({
        kind: "text",
        name,
        page,
        value: f.getText() ?? "",
        multiline: f.isMultiline(),
        max: f.getMaxLength(),
      });
    } else if (f instanceof lib.PDFCheckBox) {
      out.push({ kind: "check", name, page, value: f.isChecked() });
    } else if (f instanceof lib.PDFDropdown || f instanceof lib.PDFOptionList) {
      out.push({
        kind: "choice",
        name,
        page,
        value: f.getSelected()[0] ?? "",
        options: f.getOptions(),
      });
    } else if (f instanceof lib.PDFRadioGroup) {
      out.push({
        kind: "radio",
        name,
        page,
        value: f.getSelected() ?? "",
        options: f.getOptions(),
      });
    }
  }
  return out.sort((a, b) => (a.page || 1e9) - (b.page || 1e9));
}

/** Only Latin-1 text can be drawn with the built-in PDF fonts. */
const latin = (s: string) => /^[\x00-\xff]*$/.test(s);

/**
 * Text the built-in fonts can't draw (Arabic and other scripts) drawn by the
 * browser, which shapes and orders it correctly, at 4 px per point.
 */
async function fieldPng(
  text: string,
  w: number,
  h: number,
  multiline: boolean,
) {
  const k = 4;
  const c = document.createElement("canvas");
  c.width = Math.max(1, Math.round(w * k));
  c.height = Math.max(1, Math.round(h * k));
  const x = c.getContext("2d")!;
  const rtl = /[\u0590-\u08ff\ufb1d-\ufefc]/.test(text);
  const family =
    getComputedStyle(document.body).getPropertyValue("--font-display-face") ||
    "sans-serif";
  const pad = 2 * k;
  let size = multiline ? 11 * k : Math.min(h * 0.68, 14) * k;
  const font = (s: number) => `400 ${s}px ${family}, Tahoma, sans-serif`;
  try {
    await document.fonts.load(font(size));
  } catch {
    /* default font */
  }
  x.font = font(size);
  x.direction = rtl ? "rtl" : "ltr";
  x.textAlign = rtl ? "right" : "left";
  x.textBaseline = "middle";
  x.fillStyle = "#000";
  const ax = rtl ? c.width - pad : pad;
  if (!multiline) {
    // shrink to fit one line
    while (size > 5 * k && x.measureText(text).width > c.width - 2 * pad) {
      size -= k / 2;
      x.font = font(size);
    }
    x.fillText(text, ax, c.height / 2);
  } else {
    const lines: string[] = [];
    for (const para of text.split("\n")) {
      let line = "";
      for (const word of para.split(/\s+/)) {
        const next = line ? `${line} ${word}` : word;
        if (line && x.measureText(next).width > c.width - 2 * pad) {
          lines.push(line);
          line = word;
        } else line = next;
      }
      lines.push(line);
    }
    const lh = size * 1.3;
    lines.forEach((l, i) => x.fillText(l, ax, pad + lh * (i + 0.5)));
  }
  const blob = await new Promise<Blob>((r) =>
    c.toBlob((b) => r(b!), "image/png"),
  );
  c.width = c.height = 0;
  return new Uint8Array(await blob.arrayBuffer());
}

export async function fillForm(file: File, values: FormValues) {
  const lib = await pdfLib();
  const doc = await load(file);
  const form = doc.getForm();
  const drawn: { field: import("pdf-lib").PDFTextField; text: string }[] = [];
  for (const [name, v] of Object.entries(values)) {
    let f: import("pdf-lib").PDFField;
    try {
      f = form.getField(name);
    } catch {
      continue;
    }
    if (f instanceof lib.PDFTextField && typeof v === "string") {
      const max = f.getMaxLength();
      const text = max ? v.slice(0, max) : v;
      f.setText(text);
      if (!latin(text)) drawn.push({ field: f, text });
    } else if (f instanceof lib.PDFCheckBox) {
      if (v) f.check();
      else f.uncheck();
    } else if (
      (f instanceof lib.PDFDropdown || f instanceof lib.PDFOptionList) &&
      typeof v === "string" &&
      v
    ) {
      f.select(v);
    } else if (f instanceof lib.PDFRadioGroup && typeof v === "string" && v) {
      f.select(v);
    }
  }
  // our own appearance for text the built-in fonts can't draw
  for (const { field, text } of drawn) {
    for (const widget of field.acroField.getWidgets()) {
      const r = widget.getRectangle();
      const png = await doc.embedPng(
        await fieldPng(text, r.width, r.height, field.isMultiline()),
      );
      const stream = doc.context.formXObject(
        [
          lib.pushGraphicsState(),
          lib.concatTransformationMatrix(r.width, 0, 0, r.height, 0, 0),
          lib.drawObject("Im0"),
          lib.popGraphicsState(),
        ],
        {
          BBox: [0, 0, r.width, r.height],
          Resources: { XObject: { Im0: png.ref } },
        },
      );
      widget.setNormalAppearance(doc.context.register(stream));
    }
    form.markFieldAsClean(field.ref);
  }
  const bytes = await doc.save({ updateFieldAppearances: true });
  return {
    blob: new Blob([bytes as BlobPart], { type: "application/pdf" }),
    name: `${baseName(file.name)}-filled.pdf`,
    pages: doc.getPageCount(),
  };
}
