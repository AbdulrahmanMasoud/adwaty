"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { Copy, Download, RefreshCw } from "lucide-react";
import { Choice, Segmented } from "@/components/ui/choice";
import {
  ColorField,
  RangeField,
  TextArea,
  TextField,
  Toggle,
} from "@/components/ui/fields";
import { AlertBox, useToast } from "@/components/ui/toast";
import { useTool } from "@/components/tools/tool-context";
import { fill, formatNumber } from "@/i18n/format";
import { cn } from "@/lib/cn";
import { copyText, saveFile } from "@/tools/engine/files";

const btn = (primary = false) =>
  cn(
    "inline-flex h-12 items-center gap-2 rounded-full px-5 font-bold transition",
    primary
      ? "bg-coral text-white hover:brightness-105"
      : "border-2 border-stone-200 bg-white hover:border-ink",
  );

function useCopy() {
  const { t } = useTool();
  const toast = useToast();
  return async (text: string) => {
    const ok = await copyText(text);
    toast(
      ok
        ? {
            kind: "success",
            title: t.common.copied,
            message: t.common.copiedMsg,
          }
        : { kind: "error", title: t.errors.unknown },
    );
  };
}

/* ---------------- QR ---------------- */

export function QrTool() {
  const { t } = useTool();
  const [type, setType] = useState<"url" | "text" | "wifi">("url");
  const [url, setUrl] = useState("https://example.com");
  const [text, setText] = useState("");
  const [ssid, setSsid] = useState("");
  const [pass, setPass] = useState("");
  const [sec, setSec] = useState<"WPA" | "WEP" | "nopass">("WPA");
  const [fg, setFg] = useState("#1C1917");
  const [bg, setBg] = useState("#FFFFFF");
  const [error, setError] = useState(false);
  const canvas = useRef<HTMLCanvasElement>(null);

  const esc = (s: string) => s.replace(/([\\;,:"])/g, "\\$1");
  const payload =
    type === "url"
      ? url.trim()
      : type === "text"
        ? text
        : ssid.trim()
          ? `WIFI:T:${sec};S:${esc(ssid)};P:${esc(pass)};;`
          : "";

  useEffect(() => {
    let cancelled = false;
    const c = canvas.current;
    if (!c || !payload) return;
    const timer = setTimeout(async () => {
      const QR = await import("qrcode");
      try {
        await QR.toCanvas(c, payload, {
          width: 600,
          margin: 3,
          errorCorrectionLevel: "M",
          color: { dark: fg, light: bg },
        });
        if (!cancelled) setError(false);
      } catch {
        if (!cancelled) setError(true);
      }
    }, 150);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [payload, fg, bg]);

  return (
    <div className="mt-8 grid grid-cols-1 items-start gap-5 md:grid-cols-[minmax(0,1fr)_300px]">
      <div className="space-y-4 rounded-3xl border border-stone-200 bg-white p-5">
        <Segmented
          label=""
          value={type}
          onChange={setType}
          options={[
            { value: "url", label: t.qr.url },
            { value: "text", label: t.qr.text },
            { value: "wifi", label: t.qr.wifi },
          ]}
        />
        {type === "url" && (
          <TextField
            label={t.qr.link}
            type="url"
            dir="ltr"
            value={url}
            onChange={(e) => setUrl(e.target.value)}
          />
        )}
        {type === "text" && (
          <TextArea
            label={t.qr.text}
            rows={4}
            placeholder={t.qr.typeText}
            value={text}
            onChange={(e) => setText(e.target.value)}
          />
        )}
        {type === "wifi" && (
          <>
            <TextField
              label={t.qr.network}
              value={ssid}
              onChange={(e) => setSsid(e.target.value)}
              placeholder="Home-WiFi"
            />
            <TextField
              label={t.qr.password}
              dir="ltr"
              value={pass}
              onChange={(e) => setPass(e.target.value)}
            />
            <Choice
              label={t.qr.security}
              value={sec}
              onChange={setSec}
              options={[
                { value: "WPA", label: "WPA/WPA2" },
                { value: "WEP", label: "WEP" },
                { value: "nopass", label: t.qr.noPass },
              ]}
            />
          </>
        )}
        <div className="grid grid-cols-2 gap-3">
          <ColorField label={t.qr.fg} value={fg} onChange={setFg} />
          <ColorField label={t.qr.bg} value={bg} onChange={setBg} />
        </div>
      </div>
      <div className="rounded-3xl border border-stone-200 bg-white p-5 text-center">
        <div className="mx-auto grid size-[220px] place-items-center">
          <canvas
            ref={canvas}
            className={cn("size-full!", (!payload || error) && "hidden")}
          />
          {!payload && <p className="text-sm text-stone-400">{t.qr.empty}</p>}
        </div>
        {error && payload && (
          <p className="mt-2 text-sm font-bold text-red-600">
            {t.errors.qrTooLong}
          </p>
        )}
        <button
          type="button"
          className={cn(btn(true), "mt-4")}
          disabled={!payload || error}
          onClick={() =>
            canvas.current?.toBlob(
              (b) => b && saveFile(b, "qr-code.png"),
              "image/png",
            )
          }
        >
          <Download className="size-4" aria-hidden="true" /> {t.qr.downloadPng}
        </button>
      </div>
    </div>
  );
}

/* ---------------- JSON ---------------- */

export function JsonTool() {
  const { t } = useTool();
  const copy = useCopy();
  const [value, setValue] = useState(
    '{"name":"Adwaty","tools":112,"free":true}',
  );
  const [status, setStatus] = useState<{ ok: boolean; msg: string } | null>(
    null,
  );

  const run = (space: number) => {
    try {
      setValue(JSON.stringify(JSON.parse(value), null, space));
      setStatus({ ok: true, msg: t.json.valid });
    } catch (e) {
      setStatus({
        ok: false,
        msg: fill(t.json.error, { msg: (e as Error).message }),
      });
    }
  };

  return (
    <div className="mt-8 space-y-3">
      <TextArea
        aria-label={t.json.input}
        dir="ltr"
        rows={12}
        className="font-mono text-sm!"
        value={value}
        onChange={(e) => setValue(e.target.value)}
      />
      <div className="flex flex-wrap gap-2">
        <button type="button" className={btn(true)} onClick={() => run(2)}>
          {t.json.format}
        </button>
        <button type="button" className={btn()} onClick={() => run(0)}>
          {t.json.minify}
        </button>
        <button type="button" className={btn()} onClick={() => copy(value)}>
          <Copy className="size-4" aria-hidden="true" /> {t.common.copy}
        </button>
        <button
          type="button"
          className={btn()}
          onClick={() =>
            saveFile(
              new Blob([value], { type: "application/json" }),
              "data.json",
            )
          }
        >
          <Download className="size-4" aria-hidden="true" /> {t.common.download}
        </button>
      </div>
      {status &&
        (status.ok ? (
          <AlertBox kind="success" title={status.msg} />
        ) : (
          <div dir="ltr">
            <AlertBox kind="error" title={status.msg} />
          </div>
        ))}
    </div>
  );
}

/* ---------------- Base64 ---------------- */

function encode(s: string) {
  const bytes = new TextEncoder().encode(s);
  let bin = "";
  for (let i = 0; i < bytes.length; i += 8192)
    bin += String.fromCharCode(...bytes.subarray(i, i + 8192));
  return btoa(bin);
}
function decode(s: string) {
  const bin = atob(s.replace(/\s/g, ""));
  return new TextDecoder("utf-8", { fatal: true }).decode(
    Uint8Array.from(bin, (c) => c.charCodeAt(0)),
  );
}

export function Base64Tool() {
  const { t } = useTool();
  const copy = useCopy();
  const [mode, setMode] = useState<"enc" | "dec">("enc");
  const [input, setInput] = useState("مرحباً بك في أدواتي");
  const result = useMemo(() => {
    if (!input) return { out: "", bad: false };
    try {
      return {
        out: mode === "enc" ? encode(input) : decode(input),
        bad: false,
      };
    } catch {
      return { out: "", bad: true };
    }
  }, [input, mode]);

  return (
    <div className="mt-8 space-y-3">
      <Segmented
        label=""
        value={mode}
        onChange={setMode}
        options={[
          { value: "enc", label: t.base64.encode },
          { value: "dec", label: t.base64.decode },
        ]}
      />
      <div className="grid gap-3 md:grid-cols-2">
        <TextArea
          label={mode === "enc" ? t.base64.input : t.base64.inputDecode}
          rows={8}
          dir={mode === "enc" ? "auto" : "ltr"}
          value={input}
          onChange={(e) => setInput(e.target.value)}
        />
        <TextArea
          label={t.base64.output}
          rows={8}
          readOnly
          dir={mode === "enc" ? "ltr" : "auto"}
          className="font-mono text-sm!"
          value={result.out}
        />
      </div>
      {result.bad && <AlertBox kind="error" title={t.errors.invalidBase64} />}
      <button
        type="button"
        className={btn(true)}
        onClick={() => copy(result.out)}
        disabled={!result.out}
      >
        <Copy className="size-4" aria-hidden="true" /> {t.base64.copyOut}
      </button>
    </div>
  );
}

/* ---------------- Word counter ---------------- */

export function WordCount() {
  const { t, locale } = useTool();
  const copy = useCopy();
  const [text, setText] = useState("");
  const words = (text.match(/\S+/g) ?? []).length;
  const stats: [string, string][] = [
    [t.words.words, formatNumber(locale, words)],
    [t.words.chars, formatNumber(locale, text.length)],
    [t.words.noSpaces, formatNumber(locale, text.replace(/\s/g, "").length)],
    [
      t.words.sentences,
      formatNumber(
        locale,
        (text.match(/[^.!?؟\n]+[.!?؟]+/g) ?? []).length +
          (/[^.!?؟\s]\s*$/.test(text) ? 1 : 0),
      ),
    ],
    [
      t.words.paragraphs,
      formatNumber(
        locale,
        text.split(/\n\s*\n/).filter((p) => p.trim()).length,
      ),
    ],
    [
      t.words.reading,
      words
        ? fill(t.words.minutes, {
            n: formatNumber(locale, Math.max(1, Math.round(words / 200))),
          })
        : formatNumber(locale, 0),
    ],
  ];
  return (
    <div className="mt-8 space-y-4">
      <dl className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
        {stats.map(([label, value], i) => (
          <div
            key={label}
            className={cn(
              "flex flex-col-reverse rounded-2xl p-4",
              i === 0
                ? "bg-coral text-white"
                : "border border-stone-200 bg-white",
            )}
          >
            <dt
              className={cn(
                "text-sm",
                i === 0 ? "text-white/85" : "text-stone-500",
              )}
            >
              {label}
            </dt>
            <dd className="font-display text-2xl font-black">{value}</dd>
          </div>
        ))}
      </dl>
      <TextArea
        aria-label={t.words.placeholder}
        rows={12}
        placeholder={t.words.placeholder}
        value={text}
        onChange={(e) => setText(e.target.value)}
      />
      <div className="flex gap-2">
        <button
          type="button"
          className={btn()}
          onClick={() => copy(text)}
          disabled={!text}
        >
          <Copy className="size-4" aria-hidden="true" /> {t.common.copy}
        </button>
        <button
          type="button"
          className={btn()}
          onClick={() => setText("")}
          disabled={!text}
        >
          {t.common.clear}
        </button>
      </div>
    </div>
  );
}

/* ---------------- Password ---------------- */

const SETS = {
  upper: "ABCDEFGHJKLMNPQRSTUVWXYZ",
  lower: "abcdefghijkmnopqrstuvwxyz",
  digits: "23456789",
  symbols: "!@#$%^&*-_=+?",
};
type SetKey = keyof typeof SETS;

function randomIndex(max: number) {
  // Rejection sampling: no modulo bias
  const limit = Math.floor(0x100000000 / max) * max;
  const buf = new Uint32Array(1);
  do crypto.getRandomValues(buf);
  while (buf[0] >= limit);
  return buf[0] % max;
}

function generate(length: number, use: Record<SetKey, boolean>) {
  const active = (Object.keys(SETS) as SetKey[]).filter((k) => use[k]);
  const sets = active.length ? active : (["lower"] as SetKey[]);
  const pool = sets.map((k) => SETS[k]).join("");
  const chars = Array.from({ length }, () => pool[randomIndex(pool.length)]);
  // Guarantee one of each chosen set, at random positions
  sets.forEach((k, i) => {
    if (i < length && !chars.some((c) => SETS[k].includes(c)))
      chars[randomIndex(length)] = SETS[k][randomIndex(SETS[k].length)];
  });
  return { value: chars.join(""), bits: length * Math.log2(pool.length) };
}

export function PasswordTool() {
  const { t, locale } = useTool();
  const copy = useCopy();
  const [length, setLength] = useState(16);
  const [use, setUse] = useState<Record<SetKey, boolean>>({
    upper: true,
    lower: true,
    digits: true,
    symbols: true,
  });
  const [seed, setSeed] = useState(0);
  const [pw, setPw] = useState<{ value: string; bits: number } | null>(null);

  // Generated on the client only, so the prerendered page never contains a password
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- random value must not be prerendered
    setPw(generate(length, use));
  }, [length, use, seed]);

  const bits = pw?.bits ?? 0;
  const level =
    bits < 40
      ? [t.password.weak, "bg-red-500", 25]
      : bits < 64
        ? [t.password.medium, "bg-amber-400", 55]
        : bits < 90
          ? [t.password.strong, "bg-teal-500", 80]
          : [t.password.veryStrong, "bg-teal-600", 100];

  return (
    <div className="mt-8 grid grid-cols-1 items-start gap-5 md:grid-cols-[minmax(0,1fr)_300px]">
      <div className="rounded-3xl border border-stone-200 bg-white p-5">
        <div className="flex items-center gap-2 rounded-2xl border border-stone-200 bg-stone-50 p-2 ps-4">
          <output
            dir="ltr"
            className="min-w-0 flex-1 truncate font-mono text-lg"
          >
            {pw?.value}
          </output>
          <button
            type="button"
            className={cn(btn(true), "h-11 px-4")}
            onClick={() => pw && copy(pw.value)}
          >
            <Copy className="size-4" aria-hidden="true" /> {t.common.copy}
          </button>
        </div>
        <div className="mt-3 h-2 overflow-hidden rounded-full bg-stone-100">
          <div
            className={cn(
              "h-full rounded-full transition-all",
              level[1] as string,
            )}
            style={{ width: `${level[2]}%` }}
          />
        </div>
        <p className="mt-2 text-sm font-bold">
          {fill(t.password.strength, { s: level[0] as string })}
        </p>
        <button
          type="button"
          className={cn(btn(), "mt-4")}
          onClick={() => setSeed((s) => s + 1)}
        >
          <RefreshCw className="size-4" aria-hidden="true" />{" "}
          {t.password.generate}
        </button>
      </div>
      <div className="space-y-3 rounded-3xl border border-stone-200 bg-white p-5">
        <RangeField
          label={t.password.length}
          value={length}
          onChange={setLength}
          min={6}
          max={64}
          unit=""
        />
        {(Object.keys(SETS) as SetKey[]).map((k) => (
          <Toggle
            key={k}
            label={t.password[k]}
            checked={use[k]}
            onChange={(v) => setUse((u) => ({ ...u, [k]: v }))}
          />
        ))}
        <p className="sr-only">{formatNumber(locale, length)}</p>
      </div>
    </div>
  );
}
