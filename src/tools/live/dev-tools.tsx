"use client";

import {
  useEffect,
  useMemo,
  useRef,
  useState,
  type ChangeEvent,
  type ReactNode,
} from "react";
import {
  Camera,
  CameraOff,
  Download,
  ExternalLink,
  ImageUp,
  RefreshCw,
} from "lucide-react";
import { Choice, Segmented } from "@/components/ui/choice";
import {
  ColorField,
  TextArea,
  TextField,
  Toggle,
} from "@/components/ui/fields";
import { AlertBox } from "@/components/ui/toast";
import { useTool } from "@/components/tools/tool-context";
import { fill, formatNumber, intlLocale } from "@/i18n/format";
import { cn } from "@/lib/cn";
import { formatBytes, saveFile } from "@/tools/engine/files";
import type { RegexJob, RegexResult } from "@/tools/engine/regex.worker";
import { btn, CopyButton, Empty, Num, OutputRow, Panel } from "./shared";

const mono = "font-mono text-sm!";

/* ================= URL encode / decode ================= */

export function UrlEncode() {
  const { t } = useTool();
  const u = t.urlEncode;
  const [mode, setMode] = useState<"enc" | "dec">("enc");
  const [input, setInput] = useState(
    "https://adwaty.com/ar/بحث?q=ضغط صور&page=1",
  );
  const [whole, setWhole] = useState(false);
  const result = useMemo(() => {
    try {
      if (mode === "dec")
        return {
          out: decodeURIComponent(input.replace(/\+/g, " ")),
          bad: false,
        };
      return {
        out: whole ? encodeURI(input) : encodeURIComponent(input),
        bad: false,
      };
    } catch {
      return { out: "", bad: true };
    }
  }, [input, mode, whole]);
  return (
    <div className="mt-8 space-y-4">
      <Panel>
        <div className="flex flex-wrap items-center gap-4">
          <Segmented
            label=""
            value={mode}
            onChange={setMode}
            options={[
              { value: "enc", label: u.encode },
              { value: "dec", label: u.decode },
            ]}
          />
          {mode === "enc" && (
            <Toggle label={u.whole} checked={whole} onChange={setWhole} />
          )}
        </div>
      </Panel>
      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        <TextArea
          label={t.dev.input}
          rows={8}
          dir="auto"
          value={input}
          onChange={(e) => setInput(e.target.value)}
        />
        <TextArea
          label={t.dev.output}
          rows={8}
          dir="ltr"
          readOnly
          className={mono}
          value={result.out}
        />
      </div>
      {result.bad && <AlertBox kind="error" title={u.bad} />}
      <CopyButton text={result.out} />
    </div>
  );
}

/* ================= WhatsApp link ================= */

const COUNTRIES = [
  ["20", "eg"],
  ["966", "sa"],
  ["971", "ae"],
  ["965", "kw"],
  ["974", "qa"],
  ["973", "bh"],
  ["968", "om"],
  ["962", "jo"],
  ["212", "ma"],
  ["", "other"],
] as const;

export function WhatsappLink() {
  const { t } = useTool();
  const w = t.whatsappLink;
  const [cc, setCc] = useState("20");
  const [phone, setPhone] = useState("");
  const [msg, setMsg] = useState("");
  const [qr, setQr] = useState("");

  let digits = phone
    .replace(/[٠-٩]/g, (d) => String("٠١٢٣٤٥٦٧٨٩".indexOf(d)))
    .replace(/\D/g, "");
  if (cc)
    digits = cc + digits.replace(/^0+/, "").replace(new RegExp(`^${cc}`), "");
  const valid = digits.length >= 8 && digits.length <= 15;
  const link = valid
    ? `https://wa.me/${digits}${msg ? `?text=${encodeURIComponent(msg)}` : ""}`
    : "";

  useEffect(() => {
    let cancelled = false;
    if (!link) return;
    import("qrcode").then((QR) =>
      QR.toDataURL(link, {
        width: 480,
        margin: 2,
        color: { dark: "#1C1917" },
      }).then((url) => {
        if (!cancelled) setQr(url);
      }),
    );
    return () => {
      cancelled = true;
    };
  }, [link]);

  return (
    <div className="mt-8 grid grid-cols-1 items-start gap-5 md:grid-cols-[minmax(0,1fr)_280px]">
      <Panel>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-[180px_minmax(0,1fr)]">
          <Choice
            label={w.country}
            value={cc}
            onChange={setCc}
            options={COUNTRIES.map(([code, key]) => ({
              value: code,
              label: code ? `${w.countries[key]} +${code}` : w.countries.other,
            }))}
          />
          <TextField
            label={w.phone}
            type="tel"
            inputMode="tel"
            dir="ltr"
            placeholder={
              cc === "20"
                ? "010 1234 5678"
                : cc
                  ? "5x xxx xxxx"
                  : "+44 7700 900123"
            }
            value={phone}
            onChange={(e) => setPhone(e.target.value)}
          />
        </div>
        <TextArea
          label={w.message}
          rows={4}
          dir="auto"
          placeholder={w.messagePh}
          value={msg}
          onChange={(e) => setMsg(e.target.value)}
        />
        {phone && !valid && <AlertBox kind="warn" title={w.badPhone} />}
        <OutputRow label={w.link} value={link} />
        <div className="flex flex-wrap gap-2">
          <CopyButton text={link} />
          <a
            href={link || undefined}
            target="_blank"
            rel="noopener noreferrer"
            aria-disabled={!link}
            className={cn(btn(), !link && "pointer-events-none opacity-50")}
          >
            <ExternalLink className="size-4" aria-hidden="true" /> {w.test}
          </a>
        </div>
      </Panel>
      <Panel className="text-center">
        {link && qr ? (
          <>
            {/* eslint-disable-next-line @next/next/no-img-element -- generated data URL */}
            <img src={qr} alt={w.qrAlt} className="mx-auto size-52" />
            <a href={qr} download="whatsapp-qr.png" className={btn(true)}>
              <Download className="size-4" aria-hidden="true" /> {w.qr}
            </a>
          </>
        ) : (
          <p className="py-16 text-sm text-stone-400">{w.qrEmpty}</p>
        )}
      </Panel>
    </div>
  );
}

/* ================= UTM builder ================= */

export function UtmBuilder() {
  const { t } = useTool();
  const u = t.utm;
  const [url, setUrl] = useState("https://example.com/offer");
  const [f, setF] = useState({
    source: "facebook",
    medium: "social",
    campaign: "ramadan_sale",
    term: "",
    content: "",
  });
  let out = "";
  let bad = false;
  try {
    const x = new URL(url.trim());
    for (const [k, v] of Object.entries(f))
      if (v.trim()) x.searchParams.set(`utm_${k}`, v.trim());
    out = x.toString();
  } catch {
    bad = !!url.trim();
  }
  const field = (k: keyof typeof f, required = false) => (
    <TextField
      key={k}
      label={`${u.fields[k]}${required ? " *" : ""}`}
      dir="ltr"
      placeholder={u.ph[k]}
      value={f[k]}
      onChange={(e) => setF((s) => ({ ...s, [k]: e.target.value }))}
    />
  );
  return (
    <div className="mt-8 space-y-4">
      <Panel>
        <TextField
          label={u.url}
          type="url"
          dir="ltr"
          value={url}
          onChange={(e) => setUrl(e.target.value)}
        />
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          {field("source", true)}
          {field("medium", true)}
          {field("campaign", true)}
        </div>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          {field("term")}
          {field("content")}
        </div>
      </Panel>
      {bad ? (
        <AlertBox kind="error" title={u.bad} />
      ) : (
        <OutputRow label={u.result} value={out} />
      )}
      <CopyButton text={out} />
    </div>
  );
}

/* ================= Meta tags ================= */

const esc = (s: string) =>
  s.replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;");

export function MetaTags() {
  const { t, locale } = useTool();
  const m = t.metaTags;
  const [title, setTitle] = useState("");
  const [desc, setDesc] = useState("");
  const [url, setUrl] = useState("https://example.com/");
  const [image, setImage] = useState("");
  const [site, setSite] = useState("");

  const lines = [
    title && `<title>${esc(title)}</title>`,
    desc && `<meta name="description" content="${esc(desc)}" />`,
    url && `<link rel="canonical" href="${esc(url)}" />`,
    `<meta property="og:type" content="website" />`,
    title && `<meta property="og:title" content="${esc(title)}" />`,
    desc && `<meta property="og:description" content="${esc(desc)}" />`,
    url && `<meta property="og:url" content="${esc(url)}" />`,
    image && `<meta property="og:image" content="${esc(image)}" />`,
    site && `<meta property="og:site_name" content="${esc(site)}" />`,
    `<meta name="twitter:card" content="${image ? "summary_large_image" : "summary"}" />`,
  ].filter(Boolean);
  const html = title || desc ? lines.join("\n") : "";

  const counter = (n: number, max: number) => (
    <span
      className={cn(
        "text-xs font-bold",
        n > max ? "text-red-600" : "text-stone-400",
      )}
    >
      {formatNumber(locale, n)} / {formatNumber(locale, max)}
    </span>
  );
  let host = "";
  try {
    host =
      new URL(url).host +
      new URL(url).pathname.replace(/\/$/, "").replace(/\//g, " › ");
  } catch {}

  return (
    <div className="mt-8 grid grid-cols-1 items-start gap-5 md:grid-cols-2">
      <Panel>
        <div>
          <div className="flex justify-between">
            <label className="fld-label" htmlFor="mt-title">
              {m.title}
            </label>
            {counter(title.length, 60)}
          </div>
          <input
            id="mt-title"
            className="fld"
            dir="auto"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder={m.titlePh}
          />
        </div>
        <div>
          <div className="flex justify-between">
            <label className="fld-label" htmlFor="mt-desc">
              {m.desc}
            </label>
            {counter(desc.length, 160)}
          </div>
          <textarea
            id="mt-desc"
            rows={3}
            className="fld"
            dir="auto"
            value={desc}
            onChange={(e) => setDesc(e.target.value)}
            placeholder={m.descPh}
          />
        </div>
        <TextField
          label={m.url}
          type="url"
          dir="ltr"
          value={url}
          onChange={(e) => setUrl(e.target.value)}
        />
        <TextField
          label={m.image}
          type="url"
          dir="ltr"
          placeholder="https://example.com/cover.jpg"
          value={image}
          onChange={(e) => setImage(e.target.value)}
        />
        <TextField
          label={m.site}
          dir="auto"
          value={site}
          onChange={(e) => setSite(e.target.value)}
        />
      </Panel>
      <div className="space-y-4">
        <Panel>
          <p className="text-sm font-bold text-stone-500">{m.preview}</p>
          <div
            dir="auto"
            className="rounded-2xl border border-stone-100 p-4 font-sans"
          >
            <p className="truncate text-xs text-stone-600" dir="ltr">
              {host || "example.com"}
            </p>
            <p className="mt-1 line-clamp-1 text-xl text-[#1a0dab]">
              {title || m.titlePh}
            </p>
            <p className="mt-1 line-clamp-2 text-sm text-stone-600">
              {desc || m.descPh}
            </p>
          </div>
        </Panel>
        <TextArea
          aria-label={m.code}
          rows={10}
          dir="ltr"
          readOnly
          className={mono}
          value={html}
        />
        <CopyButton text={html} />
      </div>
    </div>
  );
}

/* ================= UUID ================= */

function uuidV7() {
  const b = crypto.getRandomValues(new Uint8Array(16));
  let ts = Date.now();
  for (let i = 5; i >= 0; i--) {
    b[i] = ts & 0xff;
    ts = Math.floor(ts / 256);
  }
  b[6] = 0x70 | (b[6] & 0x0f);
  b[8] = 0x80 | (b[8] & 0x3f);
  const h = [...b].map((x) => x.toString(16).padStart(2, "0")).join("");
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`;
}

export function UuidTool() {
  const { t } = useTool();
  const u = t.uuid;
  const [version, setVersion] = useState<"v4" | "v7">("v4");
  const [count, setCount] = useState<number | "">(5);
  const [upper, setUpper] = useState(false);
  const [hyphens, setHyphens] = useState(true);
  const [seed, setSeed] = useState(0);
  const [ids, setIds] = useState<string[]>([]);

  // random values are created in the browser only, never prerendered
  useEffect(() => {
    const n = Math.min(500, Math.max(1, count === "" ? 1 : count));
    // eslint-disable-next-line react-hooks/set-state-in-effect -- random values must not be prerendered
    setIds(
      Array.from({ length: n }, () =>
        version === "v4" ? crypto.randomUUID() : uuidV7(),
      ),
    );
  }, [version, count, seed]);

  const text = ids
    .map((id) => (hyphens ? id : id.replace(/-/g, "")))
    .map((id) => (upper ? id.toUpperCase() : id))
    .join("\n");

  return (
    <div className="mt-8 grid grid-cols-1 items-start gap-5 md:grid-cols-[300px_minmax(0,1fr)]">
      <Panel>
        <Segmented
          label={u.version}
          value={version}
          onChange={setVersion}
          options={[
            { value: "v4", label: u.v4 },
            { value: "v7", label: u.v7 },
          ]}
        />
        <Num
          label={u.count}
          value={count}
          onChange={setCount}
          min={1}
          max={500}
        />
        <Toggle label={u.upper} checked={upper} onChange={setUpper} />
        <Toggle label={u.hyphens} checked={hyphens} onChange={setHyphens} />
        <p className="text-sm text-stone-500">
          {version === "v4" ? u.v4Note : u.v7Note}
        </p>
      </Panel>
      <div className="space-y-3">
        <TextArea
          aria-label={u.result}
          rows={12}
          dir="ltr"
          readOnly
          className={mono}
          value={text}
        />
        <div className="flex flex-wrap gap-2">
          <CopyButton text={text} />
          <button
            type="button"
            className={btn()}
            onClick={() => setSeed((s) => s + 1)}
          >
            <RefreshCw className="size-4" aria-hidden="true" /> {u.regenerate}
          </button>
        </div>
      </div>
    </div>
  );
}

/* ================= Hash ================= */

const ALGOS = ["SHA-1", "SHA-256", "SHA-384", "SHA-512"] as const;

export function HashTool() {
  const { t } = useTool();
  const h = t.hash;
  const [mode, setMode] = useState<"text" | "file">("text");
  const [text, setText] = useState("أدواتي");
  const [file, setFile] = useState<File | null>(null);
  const [hashes, setHashes] = useState<Record<string, string>>({});
  const [expected, setExpected] = useState("");

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const data =
        mode === "text"
          ? new TextEncoder().encode(text)
          : file
            ? await file.arrayBuffer()
            : null;
      if (!data) return setHashes({});
      const out: Record<string, string> = {};
      for (const a of ALGOS) {
        const buf = await crypto.subtle.digest(a, data);
        out[a] = [...new Uint8Array(buf)]
          .map((x) => x.toString(16).padStart(2, "0"))
          .join("");
      }
      if (!cancelled) setHashes(out);
    })();
    return () => {
      cancelled = true;
    };
  }, [mode, text, file]);

  const want = expected.trim().toLowerCase();
  const match = want ? ALGOS.find((a) => hashes[a] === want) : undefined;

  return (
    <div className="mt-8 space-y-4">
      <Panel>
        <Segmented
          label=""
          value={mode}
          onChange={setMode}
          options={[
            { value: "text", label: h.text },
            { value: "file", label: h.file },
          ]}
        />
        {mode === "text" ? (
          <TextArea
            aria-label={h.text}
            rows={4}
            dir="auto"
            value={text}
            onChange={(e) => setText(e.target.value)}
          />
        ) : (
          <label className="flex cursor-pointer items-center gap-3 rounded-2xl border-2 border-dashed border-stone-200 p-5 hover:border-coral">
            <ImageUp className="size-6 text-coral" aria-hidden="true" />
            <span className="min-w-0 truncate font-bold">
              {file ? `${file.name} · ${formatBytes(file.size)}` : h.pick}
            </span>
            <input
              type="file"
              className="sr-only"
              onChange={(e) => setFile(e.target.files?.[0] ?? null)}
            />
          </label>
        )}
        <p className="text-sm text-stone-500">{h.local}</p>
      </Panel>
      <Panel>
        {ALGOS.map((a) => (
          <OutputRow key={a} label={a} value={hashes[a] ?? ""} />
        ))}
        <TextField
          label={h.compare}
          dir="ltr"
          placeholder={h.comparePh}
          value={expected}
          onChange={(e) => setExpected(e.target.value)}
        />
        {want &&
          (match ? (
            <AlertBox kind="success" title={fill(h.match, { a: match })} />
          ) : (
            <AlertBox kind="error" title={h.noMatch} />
          ))}
      </Panel>
    </div>
  );
}

/* ================= Color converter ================= */

type Rgb = { r: number; g: number; b: number };

function parseColor(s: string): Rgb | null {
  const v = s.trim().toLowerCase();
  let m = /^#?([0-9a-f]{3}|[0-9a-f]{6})$/.exec(v);
  if (m) {
    const h = m[1].length === 3 ? [...m[1]].map((c) => c + c).join("") : m[1];
    return {
      r: parseInt(h.slice(0, 2), 16),
      g: parseInt(h.slice(2, 4), 16),
      b: parseInt(h.slice(4, 6), 16),
    };
  }
  m =
    /^(?:rgba?\()?\s*(\d{1,3})\s*[, ]\s*(\d{1,3})\s*[, ]\s*(\d{1,3})\s*(?:[,/]\s*[\d.]+%?\s*)?\)?$/.exec(
      v,
    );
  if (m) {
    const [r, g, b] = [m[1], m[2], m[3]].map(Number);
    return r <= 255 && g <= 255 && b <= 255 ? { r, g, b } : null;
  }
  m =
    /^hsla?\(\s*([\d.]+)(?:deg)?\s*[, ]\s*([\d.]+)%\s*[, ]\s*([\d.]+)%\s*(?:[,/]\s*[\d.]+%?\s*)?\)$/.exec(
      v,
    );
  if (m) return hslToRgb(+m[1], +m[2], +m[3]);
  return null;
}

function hslToRgb(h: number, s: number, l: number): Rgb {
  s /= 100;
  l /= 100;
  const k = (n: number) => (n + h / 30) % 12;
  const a = s * Math.min(l, 1 - l);
  const f = (n: number) =>
    Math.round(
      255 * (l - a * Math.max(-1, Math.min(k(n) - 3, Math.min(9 - k(n), 1)))),
    );
  return { r: f(0), g: f(8), b: f(4) };
}

function rgbToHsl({ r, g, b }: Rgb) {
  const [R, G, B] = [r / 255, g / 255, b / 255];
  const max = Math.max(R, G, B);
  const min = Math.min(R, G, B);
  const l = (max + min) / 2;
  let h = 0;
  let s = 0;
  if (max !== min) {
    const d = max - min;
    s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
    h =
      max === R
        ? (G - B) / d + (G < B ? 6 : 0)
        : max === G
          ? (B - R) / d + 2
          : (R - G) / d + 4;
    h *= 60;
  }
  return { h: Math.round(h), s: Math.round(s * 100), l: Math.round(l * 100) };
}

const toHex = ({ r, g, b }: Rgb) =>
  `#${[r, g, b].map((x) => x.toString(16).padStart(2, "0")).join("")}`.toUpperCase();

function luminance({ r, g, b }: Rgb) {
  const c = [r, g, b].map((v) => {
    const x = v / 255;
    return x <= 0.03928 ? x / 12.92 : Math.pow((x + 0.055) / 1.055, 2.4);
  });
  return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
}
const contrast = (a: Rgb, b: Rgb) => {
  const [x, y] = [luminance(a), luminance(b)].sort((p, q) => q - p);
  return (x + 0.05) / (y + 0.05);
};

export function ColorConverter() {
  const { t, locale } = useTool();
  const c = t.colorConverter;
  const [input, setInput] = useState("#FF5A36");
  const rgb = parseColor(input);
  const hsl = rgb && rgbToHsl(rgb);
  const white = { r: 255, g: 255, b: 255 };
  const black = { r: 0, g: 0, b: 0 };

  return (
    <div className="mt-8 grid grid-cols-1 items-start gap-5 md:grid-cols-2">
      <Panel>
        <ColorField
          label={c.pick}
          value={rgb ? toHex(rgb) : "#000000"}
          onChange={setInput}
        />
        <TextField
          label={c.input}
          dir="ltr"
          placeholder="#1c1917 · rgb(28, 25, 23) · hsl(24, 10%, 10%)"
          value={input}
          onChange={(e) => setInput(e.target.value)}
        />
        {!rgb && input.trim() && <AlertBox kind="error" title={c.bad} />}
        <div
          className="h-28 rounded-2xl border border-stone-200"
          style={{ background: rgb ? toHex(rgb) : "transparent" }}
        />
      </Panel>
      {rgb && hsl ? (
        <Panel>
          <OutputRow label="HEX" value={toHex(rgb)} />
          <OutputRow label="RGB" value={`rgb(${rgb.r}, ${rgb.g}, ${rgb.b})`} />
          <OutputRow
            label="HSL"
            value={`hsl(${hsl.h}, ${hsl.s}%, ${hsl.l}%)`}
          />
          <p className="pt-2 font-display font-black">{c.contrast}</p>
          <div className="grid grid-cols-2 gap-3">
            {[
              [white, c.onWhite, "#FFFFFF"],
              [black, c.onBlack, "#000000"],
            ].map(([bg, label, hex]) => {
              const ratio = contrast(rgb, bg as Rgb);
              return (
                <div
                  key={label as string}
                  className="rounded-2xl border border-stone-200 p-3 text-center"
                  style={{ background: hex as string }}
                >
                  <p
                    className="font-display text-2xl font-black"
                    style={{ color: toHex(rgb) }}
                  >
                    Aa أ
                  </p>
                  <p
                    className={cn(
                      "text-xs font-bold",
                      hex === "#000000" ? "text-white" : "text-ink",
                    )}
                  >
                    {label as string} ·{" "}
                    {formatNumber(locale, ratio, { maximumFractionDigits: 1 })}
                    :1 · {ratio >= 4.5 ? c.pass : ratio >= 3 ? c.large : c.fail}
                  </p>
                </div>
              );
            })}
          </div>
        </Panel>
      ) : (
        <Empty text={c.empty} />
      )}
    </div>
  );
}

/* ================= Code beautifier ================= */

type Lang = "html" | "css" | "js" | "json";

async function prettify(code: string, lang: Lang, indent: "2" | "4" | "tab") {
  const [prettier, babel, estree, postcss, html] = await Promise.all([
    import("prettier/standalone"),
    import("prettier/plugins/babel"),
    import("prettier/plugins/estree"),
    import("prettier/plugins/postcss"),
    import("prettier/plugins/html"),
  ]);
  return prettier.format(code, {
    parser: { html: "html", css: "css", js: "babel", json: "json" }[lang],
    plugins: [babel, estree, postcss, html],
    tabWidth: indent === "4" ? 4 : 2,
    useTabs: indent === "tab",
    printWidth: 100,
  });
}

const SAMPLES: Record<Lang, string> = {
  html: '<div class="card"><h1>أدواتي</h1><p>أدوات <b>مجانية</b></p><ul><li>PDF</li><li>صور</li></ul></div>',
  css: ".card{padding:16px;border-radius:24px}.card h1{font-size:2rem;color:#ff5a36}@media (max-width:600px){.card{padding:8px}}",
  js: "function greet(name){const msg=`أهلًا ${name}`;if(!name){return null}return msg.trim()}",
  json: '{"name":"Adwaty","tools":[{"id":"merge-pdf","live":true}]}',
};

export function CodeBeautify() {
  const { t } = useTool();
  const cb = t.codeBeautify;
  const [lang, setLang] = useState<Lang>("html");
  const [indent, setIndent] = useState<"2" | "4" | "tab">("2");
  const [code, setCode] = useState(SAMPLES.html);
  const [out, setOut] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  const run = async () => {
    setBusy(true);
    setError("");
    try {
      setOut(await prettify(code, lang, indent));
    } catch (e) {
      setOut("");
      setError((e as Error).message.split("\n")[0]);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="mt-8 space-y-4">
      <Panel>
        <div className="flex flex-wrap items-end gap-4">
          <Segmented
            label={cb.lang}
            value={lang}
            onChange={(l) => {
              setLang(l);
              if (code === SAMPLES[lang] || !code) setCode(SAMPLES[l]);
              setOut("");
            }}
            options={[
              { value: "html", label: "HTML" },
              { value: "css", label: "CSS" },
              { value: "js", label: "JS" },
              { value: "json", label: "JSON" },
            ]}
          />
          <Segmented
            label={cb.indent}
            value={indent}
            onChange={setIndent}
            options={[
              { value: "2", label: cb.spaces2 },
              { value: "4", label: cb.spaces4 },
              { value: "tab", label: cb.tab },
            ]}
          />
        </div>
      </Panel>
      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        <TextArea
          label={t.dev.input}
          rows={14}
          dir="ltr"
          spellCheck={false}
          className={mono}
          value={code}
          onChange={(e) => setCode(e.target.value)}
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
          <AlertBox kind="error" title={error} />
        </div>
      )}
      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          className={btn(true)}
          disabled={!code || busy}
          onClick={run}
        >
          {busy ? cb.working : cb.run}
        </button>
        <CopyButton text={out} primary={false} />
      </div>
    </div>
  );
}

/* ================= Minify ================= */

export function MinifyTool() {
  const { t, locale } = useTool();
  const m = t.minify;
  const [lang, setLang] = useState<"css" | "js">("css");
  const [code, setCode] = useState(
    "/* card */\n.card {\n  padding: 16px;\n  margin: 0px 0px 0px 0px;\n  color: #ff5a36;\n}\n\n.card h1 {\n  font-weight: bold;\n}\n",
  );
  const [out, setOut] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const size = (s: string) => new TextEncoder().encode(s).length;

  const run = async () => {
    setBusy(true);
    setError("");
    try {
      if (lang === "css") {
        const { minify } = await import("csso");
        setOut(minify(code).css);
      } else {
        const { minify } = await import("terser");
        const r = await minify(code, {
          compress: true,
          mangle: true,
          format: { comments: false },
        });
        setOut(r.code ?? "");
      }
    } catch (e) {
      setOut("");
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const before = size(code);
  const after = size(out);
  return (
    <div className="mt-8 space-y-4">
      <Panel>
        <Segmented
          label=""
          value={lang}
          onChange={(l) => {
            setLang(l);
            setOut("");
            if (l === "js" && code.startsWith("/* card */"))
              setCode(
                "// greet a visitor\nfunction greet(name) {\n  const message = 'Hello, ' + name;\n  console.log(message);\n  return message;\n}\n\ngreet('Adwaty');\n",
              );
          }}
          options={[
            { value: "css", label: "CSS" },
            { value: "js", label: "JavaScript" },
          ]}
        />
      </Panel>
      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        <TextArea
          label={t.dev.input}
          rows={14}
          dir="ltr"
          spellCheck={false}
          className={mono}
          value={code}
          onChange={(e) => setCode(e.target.value)}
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
          <AlertBox kind="error" title={error} />
        </div>
      )}
      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          className={btn(true)}
          disabled={!code || busy}
          onClick={run}
        >
          {busy ? m.working : m.run}
        </button>
        <CopyButton text={out} primary={false} />
        <button
          type="button"
          className={btn()}
          disabled={!out}
          onClick={() =>
            saveFile(
              new Blob([out], {
                type: lang === "css" ? "text/css" : "text/javascript",
              }),
              `min.${lang}`,
            )
          }
        >
          <Download className="size-4" aria-hidden="true" /> {t.common.download}
        </button>
        {out && (
          <p className="text-sm font-bold text-teal-700">
            <bdi dir="ltr">
              {formatBytes(before)} → {formatBytes(after)}
            </bdi>{" "}
            ·{" "}
            {fill(t.common.saved, {
              p: formatNumber(
                locale,
                before ? Math.round((1 - after / before) * 100) : 0,
              ),
            })}
          </p>
        )}
      </div>
    </div>
  );
}

/* ================= Regex tester ================= */

const FLAGS = ["g", "i", "m", "s", "u"] as const;

export function RegexTester() {
  const { t, locale } = useTool();
  const r = t.regex;
  const [pattern, setPattern] = useState("(\\d{3})[- ]?(\\d{4})");
  const [flags, setFlags] = useState<Record<string, boolean>>({
    g: true,
    i: false,
    m: false,
    s: false,
    u: true,
  });
  const [text, setText] = useState(
    "اتصل بنا: 555-1234 أو 555 9876، والفاكس 5554321",
  );
  const [replace, setReplace] = useState("");
  const [useReplace, setUseReplace] = useState(false);
  const [res, setRes] = useState<
    RegexResult | { ok: false; error: "timeout" } | null
  >(null);
  const flagStr = FLAGS.filter((f) => flags[f]).join("");

  useEffect(() => {
    if (!pattern) return;
    const worker = new Worker(
      new URL("../engine/regex.worker.ts", import.meta.url),
      { type: "module" },
    );
    const timer = setTimeout(() => {
      worker.terminate();
      setRes({ ok: false, error: "timeout" });
    }, 1500);
    worker.onmessage = (e: MessageEvent<RegexResult>) => {
      clearTimeout(timer);
      setRes(e.data);
      worker.terminate();
    };
    const job: RegexJob = {
      pattern,
      flags: flagStr,
      text,
      replace: useReplace ? replace : null,
    };
    const debounce = setTimeout(() => worker.postMessage(job), 120);
    return () => {
      clearTimeout(debounce);
      clearTimeout(timer);
      worker.terminate();
    };
  }, [pattern, flagStr, text, replace, useReplace]);

  const highlighted = useMemo(() => {
    if (!res?.ok || !res.matches.length) return null;
    const out: ReactNode[] = [];
    let last = 0;
    res.matches.forEach((m, i) => {
      if (m.index < last) return;
      out.push(text.slice(last, m.index));
      out.push(
        <mark key={i} className="rounded bg-amber-200 px-0.5">
          {m.text || "∅"}
        </mark>,
      );
      last = m.index + m.text.length;
    });
    out.push(text.slice(last));
    return out;
  }, [res, text]);

  return (
    <div className="mt-8 space-y-4">
      <Panel>
        <div>
          <p className="fld-label">{r.pattern}</p>
          <div dir="ltr" className="fld flex items-center gap-1 font-mono">
            <span className="text-stone-400">/</span>
            <input
              aria-label={r.pattern}
              className="min-w-0 flex-1 bg-transparent outline-none"
              spellCheck={false}
              value={pattern}
              onChange={(e) => setPattern(e.target.value)}
            />
            <span className="text-stone-400">/{flagStr}</span>
          </div>
        </div>
        <div className="flex flex-wrap gap-2" dir="ltr">
          {FLAGS.map((f) => (
            <button
              key={f}
              type="button"
              aria-pressed={flags[f]}
              title={r.flags[f]}
              onClick={() => setFlags((s) => ({ ...s, [f]: !s[f] }))}
              className={cn(
                "h-10 rounded-full border-2 px-4 font-mono font-bold",
                flags[f]
                  ? "border-ink bg-ink text-white"
                  : "border-stone-200 bg-white",
              )}
            >
              {f}{" "}
              <span className="font-sans text-xs font-normal opacity-75">
                {r.flags[f]}
              </span>
            </button>
          ))}
        </div>
        <TextArea
          label={r.text}
          rows={5}
          dir="auto"
          value={text}
          onChange={(e) => setText(e.target.value)}
        />
        <Toggle
          label={r.useReplace}
          checked={useReplace}
          onChange={setUseReplace}
        />
        {useReplace && (
          <TextField
            label={r.replaceWith}
            dir="ltr"
            placeholder="($1) $2"
            value={replace}
            onChange={(e) => setReplace(e.target.value)}
          />
        )}
      </Panel>
      <div aria-live="polite">
        {!pattern || !res ? null : !res.ok ? (
          <div dir="ltr">
            <AlertBox
              kind="error"
              title={res.error === "timeout" ? r.timeout : res.error}
            />
          </div>
        ) : (
          <Panel>
            <p className="font-display font-black">
              {fill(r.found, { n: formatNumber(locale, res.matches.length) })}
              {res.truncated && ` · ${r.truncated}`}
            </p>
            {highlighted && (
              <div
                dir="auto"
                className="rounded-2xl bg-stone-50 p-4 leading-loose whitespace-pre-wrap"
              >
                {highlighted}
              </div>
            )}
            {res.matches.length > 0 && (
              <ol
                className="max-h-72 divide-y divide-stone-100 overflow-auto text-sm"
                dir="ltr"
              >
                {res.matches.slice(0, 100).map((m, i) => (
                  <li
                    key={i}
                    className="flex flex-wrap gap-x-4 gap-y-1 py-2 font-mono"
                  >
                    <span className="text-stone-400">
                      #{i + 1} @{m.index}
                    </span>
                    <span className="font-bold">{m.text}</span>
                    {m.groups.map((g, j) => (
                      <span key={j} className="text-teal-700">
                        ${j + 1}: {g ?? "—"}
                      </span>
                    ))}
                  </li>
                ))}
              </ol>
            )}
            {res.replaced !== null && (
              <>
                <TextArea
                  label={r.replaced}
                  rows={4}
                  dir="auto"
                  readOnly
                  value={res.replaced}
                />
                <CopyButton text={res.replaced} primary={false} />
              </>
            )}
          </Panel>
        )}
      </div>
    </div>
  );
}

/* ================= JWT decoder ================= */

function b64url(s: string) {
  const b = s
    .replace(/-/g, "+")
    .replace(/_/g, "/")
    .padEnd(Math.ceil(s.length / 4) * 4, "=");
  const bin = atob(b);
  return new TextDecoder().decode(Uint8Array.from(bin, (c) => c.charCodeAt(0)));
}

export function JwtDecoder() {
  const { t, locale } = useTool();
  const j = t.jwt;
  const [token, setToken] = useState(
    "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJzdWIiOiIxMjM0NSIsIm5hbWUiOiJBZHdhdHkiLCJyb2xlIjoiYWRtaW4iLCJpYXQiOjE3NjQ0MDAwMDAsImV4cCI6MTc2NDQwMzYwMH0.signature",
  );
  const parsed = useMemo(() => {
    const parts = token.trim().split(".");
    if (parts.length < 2) return null;
    try {
      return {
        header: JSON.parse(b64url(parts[0])) as Record<string, unknown>,
        payload: JSON.parse(b64url(parts[1])) as Record<string, unknown>,
      };
    } catch {
      return null;
    }
  }, [token]);
  const fmtDate = (s: unknown) =>
    typeof s === "number"
      ? new Intl.DateTimeFormat(intlLocale(locale), {
          dateStyle: "medium",
          timeStyle: "short",
        }).format(s * 1000)
      : null;
  const exp = parsed?.payload.exp;

  return (
    <div className="mt-8 space-y-4">
      <TextArea
        label={j.token}
        rows={4}
        dir="ltr"
        spellCheck={false}
        className={cn(mono, "break-all")}
        value={token}
        onChange={(e) => setToken(e.target.value)}
      />
      {!token.trim() ? null : !parsed ? (
        <AlertBox kind="error" title={j.bad} />
      ) : (
        <>
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            <TextArea
              label={j.header}
              rows={8}
              dir="ltr"
              readOnly
              className={mono}
              value={JSON.stringify(parsed.header, null, 2)}
            />
            <TextArea
              label={j.payload}
              rows={8}
              dir="ltr"
              readOnly
              className={mono}
              value={JSON.stringify(parsed.payload, null, 2)}
            />
          </div>
          <Panel>
            <dl className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              {(["iat", "nbf", "exp"] as const).map((k) =>
                fmtDate(parsed.payload[k]) ? (
                  <div key={k} className="rounded-2xl bg-cream p-3">
                    <dt className="text-sm text-stone-500">{j.claims[k]}</dt>
                    <dd className="font-bold">{fmtDate(parsed.payload[k])}</dd>
                  </div>
                ) : null,
              )}
            </dl>
            {typeof exp === "number" && <ExpiryNote exp={exp} />}
            <p className="text-sm text-stone-500">{j.note}</p>
          </Panel>
        </>
      )}
    </div>
  );
}

/** Expired or not depends on the visitor's clock, so it's decided after mount. */
function ExpiryNote({ exp }: { exp: number }) {
  const { t } = useTool();
  const [now, setNow] = useState<number | null>(null);
  useEffect(() => {
    const id = setTimeout(() => setNow(Date.now()), 0);
    return () => clearTimeout(id);
  }, []);
  if (now === null) return null;
  return exp * 1000 < now ? (
    <AlertBox kind="warn" title={t.jwt.expired} />
  ) : (
    <AlertBox kind="success" title={t.jwt.valid} />
  );
}

/* ================= CSV ↔ JSON ================= */

export function CsvJson() {
  const { t } = useTool();
  const c = t.csvJson;
  const [mode, setMode] = useState<"c2j" | "j2c">("c2j");
  const [input, setInput] = useState(
    'name,city,orders\nأحمد,القاهرة,12\nسارة,جدة,7\n"Omar, Jr.",Dubai,3',
  );
  const [header, setHeader] = useState(true);
  const [out, setOut] = useState("");
  const [error, setError] = useState("");

  useEffect(() => {
    let cancelled = false;
    import("papaparse").then(({ default: Papa }) => {
      if (cancelled) return;
      try {
        if (mode === "c2j") {
          const r = Papa.parse(input.trim(), {
            header,
            dynamicTyping: true,
            skipEmptyLines: true,
          });
          setError(
            r.errors[0]
              ? `${c.row} ${r.errors[0].row ?? "?"}: ${r.errors[0].message}`
              : "",
          );
          setOut(JSON.stringify(r.data, null, 2));
        } else {
          const data = JSON.parse(input);
          setOut(Papa.unparse(Array.isArray(data) ? data : [data]));
          setError("");
        }
      } catch (e) {
        setOut("");
        setError((e as Error).message);
      }
    });
    return () => {
      cancelled = true;
    };
  }, [input, mode, header, c.row]);

  return (
    <div className="mt-8 space-y-4">
      <Panel>
        <div className="flex flex-wrap items-center gap-4">
          <Segmented
            label=""
            value={mode}
            onChange={(m) => {
              setMode(m);
              if (out && !error) setInput(out);
            }}
            options={[
              { value: "c2j", label: "CSV → JSON" },
              { value: "j2c", label: "JSON → CSV" },
            ]}
          />
          {mode === "c2j" && (
            <Toggle label={c.header} checked={header} onChange={setHeader} />
          )}
        </div>
      </Panel>
      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        <TextArea
          label={t.dev.input}
          rows={12}
          dir="auto"
          spellCheck={false}
          className={mono}
          value={input}
          onChange={(e) => setInput(e.target.value)}
        />
        <TextArea
          label={t.dev.output}
          rows={12}
          dir="auto"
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
        <button
          type="button"
          className={btn()}
          disabled={!out}
          onClick={() =>
            mode === "c2j"
              ? saveFile(
                  new Blob([out], { type: "application/json" }),
                  "data.json",
                )
              : // BOM so Excel opens Arabic correctly
                saveFile(
                  new Blob(["﻿", out], { type: "text/csv;charset=utf-8" }),
                  "data.csv",
                )
          }
        >
          <Download className="size-4" aria-hidden="true" />{" "}
          {mode === "c2j" ? c.downloadJson : c.downloadCsv}
        </button>
      </div>
    </div>
  );
}

/* ================= QR reader ================= */

async function decodeImage(src: CanvasImageSource, sw: number, sh: number) {
  const { default: jsQR } = await import("jsqr");
  const scale = Math.min(1, 1600 / Math.max(sw, sh));
  const w = Math.max(1, Math.round(sw * scale));
  const h = Math.max(1, Math.round(sh * scale));
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d", { willReadFrequently: true })!;
  ctx.drawImage(src, 0, 0, w, h);
  const img = ctx.getImageData(0, 0, w, h);
  return (
    jsQR(img.data, w, h, { inversionAttempts: "attemptBoth" })?.data ?? null
  );
}

export function QrReader() {
  const { t } = useTool();
  const q = t.qrReader;
  const [result, setResult] = useState<string | null>(null);
  const [status, setStatus] = useState<
    "idle" | "reading" | "none" | "camera" | "denied"
  >("idle");
  const video = useRef<HTMLVideoElement>(null);
  const stream = useRef<MediaStream | null>(null);

  const stopCamera = () => {
    stream.current?.getTracks().forEach((tr) => tr.stop());
    stream.current = null;
  };
  useEffect(() => stopCamera, []);

  const readFile = async (file: File | undefined) => {
    if (!file?.type.startsWith("image/")) return;
    stopCamera();
    setStatus("reading");
    try {
      const bmp = await createImageBitmap(file);
      const text = await decodeImage(bmp, bmp.width, bmp.height);
      setResult(text);
      setStatus(text === null ? "none" : "idle");
    } catch {
      setStatus("none");
    }
  };

  // paste an image anywhere on the page
  useEffect(() => {
    const onPaste = (e: ClipboardEvent) => {
      const file = [...(e.clipboardData?.files ?? [])].find((f) =>
        f.type.startsWith("image/"),
      );
      if (file) readFile(file);
    };
    window.addEventListener("paste", onPaste);
    return () => window.removeEventListener("paste", onPaste);
  });

  const startCamera = async () => {
    setResult(null);
    try {
      stream.current = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: "environment" },
      });
      setStatus("camera");
      const v = video.current!;
      v.srcObject = stream.current;
      await v.play();
      const tick = async () => {
        if (!stream.current) return;
        if (v.videoWidth) {
          const text = await decodeImage(v, v.videoWidth, v.videoHeight);
          if (text !== null) {
            setResult(text);
            setStatus("idle");
            stopCamera();
            return;
          }
        }
        setTimeout(tick, 250);
      };
      tick();
    } catch {
      setStatus("denied");
    }
  };

  const isUrl = result !== null && /^https?:\/\//i.test(result);

  return (
    <div className="mt-8 grid grid-cols-1 items-start gap-5 md:grid-cols-2">
      <Panel>
        <label
          className="flex cursor-pointer flex-col items-center gap-3 rounded-2xl border-2 border-dashed border-stone-200 p-8 text-center hover:border-coral"
          onDragOver={(e) => e.preventDefault()}
          onDrop={(e) => {
            e.preventDefault();
            readFile(e.dataTransfer.files[0]);
          }}
        >
          <ImageUp className="size-8 text-coral" aria-hidden="true" />
          <span className="font-bold">{q.pick}</span>
          <span className="text-sm text-stone-500">{q.pickSub}</span>
          <input
            type="file"
            accept="image/*"
            className="sr-only"
            onChange={(e: ChangeEvent<HTMLInputElement>) =>
              readFile(e.target.files?.[0])
            }
          />
        </label>
        {status === "camera" ? (
          <button
            type="button"
            className={btn()}
            onClick={() => {
              stopCamera();
              setStatus("idle");
            }}
          >
            <CameraOff className="size-4" aria-hidden="true" /> {q.stop}
          </button>
        ) : (
          <button type="button" className={btn()} onClick={startCamera}>
            <Camera className="size-4" aria-hidden="true" /> {q.camera}
          </button>
        )}
        <video
          ref={video}
          playsInline
          muted
          className={cn(
            "w-full rounded-2xl bg-ink",
            status !== "camera" && "hidden",
          )}
        />
      </Panel>
      <div aria-live="polite" className="space-y-3">
        {status === "reading" && <Empty text={q.reading} />}
        {status === "none" && <AlertBox kind="warn" title={q.none} />}
        {status === "denied" && <AlertBox kind="error" title={q.denied} />}
        {result !== null && (
          <Panel>
            <p className="text-sm font-bold text-stone-500">{q.result}</p>
            <p dir="auto" className="font-mono text-lg break-all">
              {result}
            </p>
            <div className="flex flex-wrap gap-2">
              <CopyButton text={result} />
              {isUrl && (
                <a
                  href={result}
                  target="_blank"
                  rel="noopener noreferrer nofollow"
                  className={btn()}
                >
                  <ExternalLink className="size-4" aria-hidden="true" />{" "}
                  {q.open}
                </a>
              )}
            </div>
            {isUrl && <p className="text-xs text-stone-500">{q.linkNote}</p>}
          </Panel>
        )}
        {status === "idle" && result === null && <Empty text={q.empty} />}
      </div>
    </div>
  );
}

/* ================= Barcode ================= */

const BAR_FORMATS = [
  "CODE128",
  "EAN13",
  "EAN8",
  "UPC",
  "CODE39",
  "ITF14",
] as const;
type BarFormat = (typeof BAR_FORMATS)[number];
const BAR_SAMPLE: Record<BarFormat, string> = {
  CODE128: "ADWATY-2026",
  EAN13: "622100012345",
  EAN8: "6221000",
  UPC: "03600029145",
  CODE39: "ADWATY",
  ITF14: "1622100012345",
};

export function BarcodeTool() {
  const { t } = useTool();
  const b = t.barcode;
  const [format, setFormat] = useState<BarFormat>("EAN13");
  const [value, setValue] = useState(BAR_SAMPLE.EAN13);
  const [showText, setShowText] = useState(true);
  const [color, setColor] = useState("#1C1917");
  const [valid, setValid] = useState(true);
  const svg = useRef<SVGSVGElement>(null);

  useEffect(() => {
    let cancelled = false;
    import("jsbarcode").then(({ default: JsBarcode }) => {
      if (cancelled || !svg.current) return;
      let ok = true;
      try {
        JsBarcode(svg.current, value || " ", {
          format,
          displayValue: showText,
          lineColor: color,
          background: "#ffffff",
          width: 2,
          height: 90,
          margin: 12,
          font: "monospace",
          valid: (v: boolean) => (ok = v),
        });
      } catch {
        ok = false;
      }
      setValid(ok && !!value);
    });
    return () => {
      cancelled = true;
    };
  }, [format, value, showText, color]);

  const svgText = () => new XMLSerializer().serializeToString(svg.current!);
  const downloadPng = () => {
    const el = svg.current!;
    const { width, height } = el.getBBox();
    const img = new Image();
    img.onload = () => {
      const c = document.createElement("canvas");
      c.width = Math.ceil(width * 3);
      c.height = Math.ceil(height * 3);
      const ctx = c.getContext("2d")!;
      ctx.fillStyle = "#fff";
      ctx.fillRect(0, 0, c.width, c.height);
      ctx.drawImage(img, 0, 0, c.width, c.height);
      c.toBlob(
        (blob) => blob && saveFile(blob, `barcode-${format}.png`),
        "image/png",
      );
    };
    img.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svgText())}`;
  };

  return (
    <div className="mt-8 grid grid-cols-1 items-start gap-5 md:grid-cols-[320px_minmax(0,1fr)]">
      <Panel>
        <Choice
          label={b.format}
          value={format}
          onChange={(f) => {
            setFormat(f);
            setValue(BAR_SAMPLE[f]);
          }}
          options={BAR_FORMATS.map((f) => ({ value: f, label: b.formats[f] }))}
        />
        <TextField
          label={b.value}
          dir="ltr"
          value={value}
          onChange={(e) => setValue(e.target.value)}
        />
        <p className="text-sm text-stone-500">{b.hints[format]}</p>
        <Toggle label={b.showText} checked={showText} onChange={setShowText} />
        <ColorField label={b.color} value={color} onChange={setColor} />
      </Panel>
      <Panel className="text-center">
        <div className={cn("overflow-x-auto", !valid && "hidden")}>
          <svg
            ref={svg}
            className="mx-auto max-w-full"
            role="img"
            aria-label={`${format} ${value}`}
          />
        </div>
        {!valid && <AlertBox kind="error" title={b.invalid} />}
        <div className="flex flex-wrap justify-center gap-2">
          <button
            type="button"
            className={btn(true)}
            disabled={!valid}
            onClick={downloadPng}
          >
            <Download className="size-4" aria-hidden="true" /> PNG
          </button>
          <button
            type="button"
            className={btn()}
            disabled={!valid}
            onClick={() =>
              saveFile(
                new Blob([svgText()], { type: "image/svg+xml" }),
                `barcode-${format}.svg`,
              )
            }
          >
            <Download className="size-4" aria-hidden="true" /> SVG
          </button>
        </div>
      </Panel>
    </div>
  );
}
