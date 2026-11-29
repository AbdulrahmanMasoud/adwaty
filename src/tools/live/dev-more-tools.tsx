"use client";

import {
  useEffect,
  useMemo,
  useState,
  useSyncExternalStore,
  type ReactNode,
} from "react";
import { Download } from "lucide-react";
import { Segmented } from "@/components/ui/choice";
import { TextArea, TextField, Toggle } from "@/components/ui/fields";
import { AlertBox } from "@/components/ui/toast";
import { FileTool } from "@/components/tools/file-tool";
import { useTool } from "@/components/tools/tool-context";
import { fill, formatNumber, intlLocale } from "@/i18n/format";
import { ToolError } from "@/tools/engine/errors";
import { baseName, saveFile } from "@/tools/engine/files";
import { sanitize } from "@/tools/engine/print-doc";
import { zipFiles } from "@/tools/engine/pdf-read";
import { btn, CopyButton, Num, OutputRow, Panel } from "./shared";

const mono = "font-mono text-sm!";

/** Two text panes: input → output, with an error line and actions. */
function Converter({
  top,
  input,
  setInput,
  out,
  error,
  actions,
}: {
  top?: ReactNode;
  input: string;
  setInput: (s: string) => void;
  out: string;
  error: string;
  actions?: ReactNode;
}) {
  const { t } = useTool();
  return (
    <div className="mt-8 space-y-4">
      {top && <Panel>{top}</Panel>}
      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        <TextArea
          label={t.dev.input}
          rows={14}
          dir="ltr"
          spellCheck={false}
          className={mono}
          value={input}
          onChange={(e) => setInput(e.target.value)}
        />
        <TextArea
          label={t.dev.output}
          rows={14}
          dir="ltr"
          readOnly
          className={mono}
          value={out}
        />
      </div>
      {error && (
        <div dir="ltr">
          <AlertBox kind="warn" title={error} />
        </div>
      )}
      <div className="flex flex-wrap gap-2">
        <CopyButton text={out} />
        {actions}
      </div>
    </div>
  );
}

function DownloadBtn({
  text,
  name,
  type,
  label,
}: {
  text: string;
  name: string;
  type: string;
  label: string;
}) {
  return (
    <button
      type="button"
      className={btn()}
      disabled={!text}
      onClick={() => saveFile(new Blob([text], { type }), name)}
    >
      <Download className="size-4" aria-hidden="true" /> {label}
    </button>
  );
}

/* ================= Unix time ================= */

function useNow() {
  return useSyncExternalStore(
    (cb) => {
      const id = setInterval(cb, 1000);
      return () => clearInterval(id);
    },
    () => Math.floor(Date.now() / 1000),
    () => 0,
  );
}

export function UnixTime() {
  const { t, locale } = useTool();
  const u = t.unixTime;
  const now = useNow();
  const [stamp, setStamp] = useState("");
  const [local, setLocal] = useState("");
  const value = stamp.trim() || (now ? String(now) : "");
  const n = Number(value);
  // 13 digits = milliseconds
  const ms =
    Number.isFinite(n) && value !== ""
      ? Math.abs(n) >= 1e12
        ? n
        : n * 1000
      : NaN;
  const d = new Date(ms);
  const ok = Number.isFinite(ms) && !Number.isNaN(d.getTime());
  const human = (tz?: string) =>
    new Intl.DateTimeFormat(intlLocale(locale), {
      dateStyle: "full",
      timeStyle: "medium",
      timeZone: tz,
    }).format(d);
  const fromLocal = local ? Math.floor(new Date(local).getTime() / 1000) : null;
  return (
    <div className="mt-8 grid grid-cols-1 items-start gap-5 md:grid-cols-2">
      <Panel>
        <p className="text-sm text-stone-500">{u.now}</p>
        <p dir="ltr" className="font-mono text-3xl font-black">
          {now || "…"}
        </p>
        <TextField
          label={u.stamp}
          dir="ltr"
          inputMode="numeric"
          placeholder={now ? String(now) : ""}
          value={stamp}
          onChange={(e) => setStamp(e.target.value.replace(/[^\d-]/g, ""))}
        />
        {ok ? (
          <div className="space-y-3">
            <OutputRow label={u.local} value={human()} dir="auto" />
            <OutputRow label="UTC" value={human("UTC")} dir="auto" />
            <OutputRow label="ISO 8601" value={d.toISOString()} />
            <OutputRow label={u.ms} value={String(ms)} />
          </div>
        ) : (
          value && <AlertBox kind="warn" title={u.bad} />
        )}
      </Panel>
      <Panel>
        <TextField
          label={u.fromDate}
          type="datetime-local"
          dir="ltr"
          step={1}
          value={local}
          onChange={(e) => setLocal(e.target.value)}
        />
        {fromLocal !== null && Number.isFinite(fromLocal) && (
          <div className="space-y-3">
            <OutputRow label={u.seconds} value={String(fromLocal)} />
            <OutputRow label={u.ms} value={String(fromLocal * 1000)} />
          </div>
        )}
        <p className="text-sm text-stone-500">{u.hint}</p>
      </Panel>
    </div>
  );
}

/* ================= XML ↔ JSON ================= */

export function XmlJson() {
  const { t } = useTool();
  const x = t.xmlJson;
  const [mode, setMode] = useState<"x2j" | "j2x">("x2j");
  const [attrs, setAttrs] = useState(true);
  const [input, setInput] = useState(
    '<?xml version="1.0"?>\n<shop name="أدواتي">\n  <item id="1">\n    <title>PDF</title>\n    <price>0</price>\n  </item>\n  <item id="2">\n    <title>QR</title>\n    <price>0</price>\n  </item>\n</shop>',
  );
  const [out, setOut] = useState("");
  const [error, setError] = useState("");
  useEffect(() => {
    let cancelled = false;
    import("fast-xml-parser").then(
      ({ XMLParser, XMLBuilder, XMLValidator }) => {
        if (cancelled) return;
        const opts = {
          ignoreAttributes: !attrs,
          attributeNamePrefix: "@_",
          format: true,
          indentBy: "  ",
        };
        try {
          if (mode === "x2j") {
            const v = XMLValidator.validate(input);
            if (v !== true)
              throw new Error(`${x.line} ${v.err.line}: ${v.err.msg}`);
            setOut(JSON.stringify(new XMLParser(opts).parse(input), null, 2));
          } else {
            setOut(new XMLBuilder(opts).build(JSON.parse(input)));
          }
          setError("");
        } catch (e) {
          setOut("");
          setError((e as Error).message);
        }
      },
    );
    return () => {
      cancelled = true;
    };
  }, [input, mode, attrs, x.line]);
  return (
    <Converter
      input={input}
      setInput={setInput}
      out={out}
      error={error}
      top={
        <div className="flex flex-wrap items-center gap-4">
          <Segmented
            label=""
            value={mode}
            onChange={(m) => {
              setMode(m);
              if (out && !error) setInput(out);
            }}
            options={[
              { value: "x2j", label: "XML → JSON" },
              { value: "j2x", label: "JSON → XML" },
            ]}
          />
          <Toggle label={x.attrs} checked={attrs} onChange={setAttrs} />
        </div>
      }
      actions={
        <DownloadBtn
          text={out}
          name={mode === "x2j" ? "data.json" : "data.xml"}
          type={mode === "x2j" ? "application/json" : "application/xml"}
          label={x.download}
        />
      }
    />
  );
}

/* ================= YAML ↔ JSON ================= */

export function YamlJson() {
  const { t } = useTool();
  const y = t.yamlJson;
  const [mode, setMode] = useState<"y2j" | "j2y">("y2j");
  const [input, setInput] = useState(
    "name: أدواتي\nfree: true\ntools:\n  - pdf\n  - image\nlimits:\n  upload_mb: 0 # no limit\n",
  );
  const [out, setOut] = useState("");
  const [error, setError] = useState("");
  useEffect(() => {
    let cancelled = false;
    import("yaml").then((YAML) => {
      if (cancelled) return;
      try {
        if (mode === "y2j") {
          const docs = YAML.parseAllDocuments(input);
          const errs = docs.flatMap((d) => d.errors);
          if (errs.length) throw new Error(errs[0].message);
          const data = docs.map((d) => d.toJS());
          setOut(JSON.stringify(data.length === 1 ? data[0] : data, null, 2));
        } else setOut(YAML.stringify(JSON.parse(input)));
        setError("");
      } catch (e) {
        setOut("");
        setError((e as Error).message);
      }
    });
    return () => {
      cancelled = true;
    };
  }, [input, mode]);
  return (
    <Converter
      input={input}
      setInput={setInput}
      out={out}
      error={error}
      top={
        <Segmented
          label=""
          value={mode}
          onChange={(m) => {
            setMode(m);
            if (out && !error) setInput(out);
          }}
          options={[
            { value: "y2j", label: "YAML → JSON" },
            { value: "j2y", label: "JSON → YAML" },
          ]}
        />
      }
      actions={
        <DownloadBtn
          text={out}
          name={mode === "y2j" ? "data.json" : "data.yaml"}
          type="text/plain"
          label={y.download}
        />
      }
    />
  );
}

/* ================= Split CSV ================= */

const isCsv = (f: File) =>
  /\.(csv|tsv|txt)$/i.test(f.name) || f.type === "text/csv";

export function SplitCsv() {
  const { t, locale } = useTool();
  const s = t.splitCsv;
  const [rows, setRows] = useState<number | "">(1000);
  const [header, setHeader] = useState(true);
  return (
    <FileTool
      kind="data"
      accept={isCsv}
      acceptAttr=".csv,.tsv,.txt,text/csv"
      multiple={false}
      run={async ([f]) => {
        if (rows === "" || rows < 1) throw new ToolError("needSize");
        const { default: Papa } = await import("papaparse");
        const text = await f.text();
        const r = Papa.parse<string[]>(text.replace(/^﻿/, ""), {
          skipEmptyLines: true,
        });
        const data = r.data;
        if (!data.length) throw new ToolError("emptyText");
        const head = header ? data[0] : null;
        const body = header ? data.slice(1) : data;
        const delimiter = r.meta.delimiter;
        const parts = [];
        for (let i = 0, k = 1; i < body.length; i += rows, k++) {
          const chunk = body.slice(i, i + rows);
          const csv = Papa.unparse(head ? [head, ...chunk] : chunk, {
            delimiter,
          });
          parts.push({
            blob: new Blob(["﻿", csv], { type: "text/csv;charset=utf-8" }),
            name: `${baseName(f.name)}-part${k}.csv`,
            note: fill(s.rows, { n: formatNumber(locale, chunk.length) }),
          });
        }
        if (parts.length < 2) return parts;
        const zip = await zipFiles(parts, `${baseName(f.name)}-parts.zip`);
        return [
          {
            ...zip,
            note: fill(s.all, { n: formatNumber(locale, parts.length) }),
          },
          ...parts,
        ];
      }}
      options={
        <>
          <Num
            label={s.per}
            value={rows}
            onChange={setRows}
            min={1}
            max={10_000_000}
            step={100}
          />
          <Toggle label={s.header} checked={header} onChange={setHeader} />
          <p className="text-sm text-stone-500">{s.hint}</p>
        </>
      }
    />
  );
}

/* ================= Number bases ================= */

const BASES = [
  { b: 2, key: "bin" },
  { b: 8, key: "oct" },
  { b: 10, key: "dec" },
  { b: 16, key: "hex" },
  { b: 36, key: "b36" },
] as const;

function parseBig(s: string, base: number): bigint | null {
  const clean = s
    .trim()
    .toLowerCase()
    .replace(/[\s_]/g, "")
    .replace(/^0[bxo]/, "");
  if (!clean) return null;
  const neg = clean.startsWith("-");
  const digits = neg ? clean.slice(1) : clean;
  const valid = "0123456789abcdefghijklmnopqrstuvwxyz".slice(0, base);
  let v = BigInt(0);
  const B = BigInt(base);
  for (const ch of digits) {
    const d = valid.indexOf(ch);
    if (d < 0) return null;
    v = v * B + BigInt(d);
  }
  return neg ? -v : v;
}

export function NumberBase() {
  const { t } = useTool();
  const nb = t.numberBase;
  const [from, setFrom] = useState<"2" | "8" | "10" | "16" | "36">("10");
  const [input, setInput] = useState("2026");
  const v = parseBig(input, +from);
  return (
    <div className="mt-8 grid grid-cols-1 items-start gap-5 md:grid-cols-2">
      <Panel>
        <Segmented
          label={nb.from}
          value={from}
          onChange={setFrom}
          options={BASES.map((x) => ({
            value: String(x.b) as "2",
            label: nb.names[x.key],
          }))}
        />
        <TextField
          label={nb.number}
          dir="ltr"
          spellCheck={false}
          className={mono}
          value={input}
          onChange={(e) => setInput(e.target.value)}
        />
        {input.trim() && v === null && <AlertBox kind="warn" title={nb.bad} />}
        <p className="text-sm text-stone-500">{nb.hint}</p>
      </Panel>
      <Panel>
        {BASES.map((x) => (
          <OutputRow
            key={x.b}
            label={`${nb.names[x.key]} (${x.b})`}
            value={v === null ? "" : v.toString(x.b).toUpperCase()}
          />
        ))}
      </Panel>
    </div>
  );
}

/* ================= Markdown editor ================= */

export function MarkdownEditor() {
  const { t } = useTool();
  const m = t.markdownEditor;
  const [src, setSrc] = useState(m.sample);
  const [html, setHtml] = useState("");
  const [view, setView] = useState<"split" | "edit" | "preview">("split");
  useEffect(() => {
    let cancelled = false;
    const id = setTimeout(async () => {
      const { marked } = await import("marked");
      const out = sanitize(
        marked.parse(src, { gfm: true, breaks: true, async: false }) as string,
      );
      if (!cancelled) setHtml(out);
    }, 120);
    return () => {
      cancelled = true;
      clearTimeout(id);
    };
  }, [src]);
  const words = useMemo(
    () => (src.trim() ? src.trim().split(/\s+/).length : 0),
    [src],
  );
  const page = `<!doctype html><html><head><meta charset="utf-8"><title>Document</title></head><body>${html}</body></html>`;
  return (
    <div className="mt-8 space-y-4">
      <Panel className="flex flex-wrap items-center justify-between gap-3">
        <Segmented
          label=""
          value={view}
          onChange={setView}
          options={[
            { value: "split", label: m.split },
            { value: "edit", label: m.edit },
            { value: "preview", label: m.preview },
          ]}
        />
        <span className="text-sm text-stone-500">
          {fill(m.words, { n: words })}
        </span>
      </Panel>
      <div
        className={
          view === "split" ? "grid grid-cols-1 gap-4 md:grid-cols-2" : ""
        }
      >
        {view !== "preview" && (
          <TextArea
            aria-label="Markdown"
            rows={20}
            dir="auto"
            spellCheck={false}
            className={mono}
            value={src}
            onChange={(e) => setSrc(e.target.value)}
          />
        )}
        {view !== "edit" && (
          <article
            dir="auto"
            className="md-preview max-h-[40rem] min-h-80 overflow-auto rounded-3xl border border-stone-200 bg-white p-5 leading-8 [&_a]:text-coral [&_a]:underline [&_blockquote]:border-s-4 [&_blockquote]:border-stone-200 [&_blockquote]:ps-4 [&_blockquote]:text-stone-600 [&_code]:rounded [&_code]:bg-stone-100 [&_code]:px-1 [&_h1]:mb-3 [&_h1]:text-3xl [&_h1]:font-black [&_h2]:mt-5 [&_h2]:mb-2 [&_h2]:text-2xl [&_h2]:font-bold [&_h3]:mt-4 [&_h3]:text-xl [&_h3]:font-bold [&_img]:max-w-full [&_li]:ms-5 [&_ol]:list-decimal [&_p]:mb-3 [&_pre]:my-3 [&_pre]:overflow-auto [&_pre]:rounded-xl [&_pre]:bg-stone-100 [&_pre]:p-3 [&_pre]:text-start [&_table]:my-3 [&_table]:w-full [&_td]:border [&_td]:border-stone-200 [&_td]:p-2 [&_th]:border [&_th]:border-stone-200 [&_th]:bg-stone-50 [&_th]:p-2 [&_ul]:list-disc"
            // sanitized: scripts, event handlers and javascript: links are removed
            dangerouslySetInnerHTML={{ __html: html }}
          />
        )}
      </div>
      <div className="flex flex-wrap gap-2">
        <CopyButton text={src} label={m.copyMd} />
        <CopyButton text={html} primary={false} label={m.copyHtml} />
        <DownloadBtn
          text={src}
          name="document.md"
          type="text/markdown"
          label={m.downloadMd}
        />
        <DownloadBtn
          text={page}
          name="document.html"
          type="text/html"
          label={m.downloadHtml}
        />
      </div>
    </div>
  );
}
