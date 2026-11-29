"use client";

import {
  useMemo,
  useRef,
  useState,
  useLayoutEffect,
  useSyncExternalStore,
  type KeyboardEvent,
  type ReactNode,
} from "react";
import { ArrowLeftRight, Copy, Delete, RefreshCw, Space } from "lucide-react";
import { diffChars, diffLines, diffWords } from "diff";
import { Choice, Segmented } from "@/components/ui/choice";
import {
  NumberField,
  TextArea,
  TextField,
  Toggle,
} from "@/components/ui/fields";
import { AlertBox, useToast } from "@/components/ui/toast";
import { useTool } from "@/components/tools/tool-context";
import { fill, formatNumber, intlLocale } from "@/i18n/format";
import { cn } from "@/lib/cn";
import { copyText } from "@/tools/engine/files";
import { englishAmount, tafqit, type Currency } from "@/tools/engine/tafqit";

/* ================= shared ================= */

const btn = (primary = false) =>
  cn(
    "inline-flex h-12 items-center justify-center gap-2 rounded-full px-5 font-bold transition disabled:opacity-50",
    primary
      ? "bg-coral text-white hover:brightness-105"
      : "border-2 border-stone-200 bg-white hover:border-ink",
  );

function Panel({
  children,
  className,
}: {
  children: ReactNode;
  className?: string;
}) {
  return (
    <div
      className={cn(
        "space-y-4 rounded-3xl border border-stone-200 bg-white p-5",
        className,
      )}
    >
      {children}
    </div>
  );
}

function Empty({ text }: { text: string }) {
  return (
    <div className="grid min-h-40 place-items-center rounded-3xl border-2 border-dashed border-stone-200 p-6 text-center text-stone-400">
      {text}
    </div>
  );
}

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

function CopyButton({
  text,
  primary = true,
}: {
  text: string;
  primary?: boolean;
}) {
  const { t } = useTool();
  const copy = useCopy();
  return (
    <button
      type="button"
      className={btn(primary)}
      disabled={!text}
      onClick={() => copy(text)}
    >
      <Copy className="size-4" aria-hidden="true" /> {t.common.copy}
    </button>
  );
}

/** Input on one side, read-only output on the other, options above. */
function InOut({
  options,
  input,
  setInput,
  output,
  note,
  inputDir = "auto",
  outputDir = "auto",
  placeholder,
}: {
  options?: ReactNode;
  input: string;
  setInput: (v: string) => void;
  output: string;
  note?: ReactNode;
  inputDir?: string;
  outputDir?: string;
  placeholder?: string;
}) {
  const { t } = useTool();
  return (
    <div className="mt-8 space-y-4">
      {options && <Panel>{options}</Panel>}
      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        <TextArea
          label={t.text.input}
          rows={10}
          dir={inputDir}
          placeholder={placeholder}
          value={input}
          onChange={(e) => setInput(e.target.value)}
        />
        <TextArea
          label={t.text.output}
          rows={10}
          dir={outputDir}
          readOnly
          value={output}
        />
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <CopyButton text={output} />
        <button
          type="button"
          className={btn()}
          disabled={!input}
          onClick={() => setInput("")}
        >
          {t.common.clear}
        </button>
        {note && <p className="text-sm text-stone-500">{note}</p>}
      </div>
    </div>
  );
}

/* ================= Arabic ↔ Western numerals ================= */

const AR_DIGITS = "٠١٢٣٤٥٦٧٨٩";
const FA_DIGITS = "۰۱۲۳۴۵۶۷۸۹";

export function ArabicNumbers() {
  const { t } = useTool();
  const [mode, setMode] = useState<"toWestern" | "toArabic">("toWestern");
  const [input, setInput] = useState(
    "رقم الطلب ٤٥٨٢١ بتاريخ ٢٠٢٦/١١/٢٩ والمبلغ ١٬٢٥٠٫٧٥",
  );
  const output = useMemo(
    () =>
      mode === "toWestern"
        ? input
            .replace(/[٠-٩]/g, (d) => String(AR_DIGITS.indexOf(d)))
            .replace(/[۰-۹]/g, (d) => String(FA_DIGITS.indexOf(d)))
            .replace(/٫/g, ".")
            .replace(/٬/g, ",")
        : input
            .replace(/(\d)\.(\d)/g, "$1٫$2")
            .replace(/(\d),(\d)/g, "$1٬$2")
            .replace(/\d/g, (d) => AR_DIGITS[+d]),
    [input, mode],
  );
  return (
    <InOut
      options={
        <Segmented
          label=""
          value={mode}
          onChange={setMode}
          options={[
            { value: "toWestern", label: t.arabicNumbers.toWestern },
            { value: "toArabic", label: t.arabicNumbers.toArabic },
          ]}
        />
      }
      input={input}
      setInput={setInput}
      output={output}
    />
  );
}

/* ================= Remove diacritics ================= */

export function RemoveTashkeel() {
  const { t, locale } = useTool();
  const [input, setInput] = useState(
    "بِسْمِ اللَّهِ الرَّحْمَٰنِ الرَّحِيمِ، أَهْلًا وَسَهْلًا بِكُــــمْ",
  );
  const [tatweel, setTatweel] = useState(true);
  const [alef, setAlef] = useState(false);
  const output = useMemo(() => {
    let s = input.replace(/[ؐ-ًؚ-ٰٟۖ-ۭ]/g, "");
    if (tatweel) s = s.replace(/ـ/g, "");
    if (alef) s = s.replace(/[أإآٱ]/g, "ا").replace(/ى(?=\s|$)/g, "ي");
    return s;
  }, [input, tatweel, alef]);
  const removed = input.length - output.length;
  return (
    <InOut
      options={
        <div className="grid gap-3 sm:grid-cols-2">
          <Toggle
            label={t.removeTashkeel.tatweel}
            checked={tatweel}
            onChange={setTatweel}
          />
          <Toggle
            label={t.removeTashkeel.alef}
            checked={alef}
            onChange={setAlef}
          />
        </div>
      }
      input={input}
      setInput={setInput}
      output={output}
      note={
        removed > 0 &&
        fill(t.removeTashkeel.removed, { n: formatNumber(locale, removed) })
      }
    />
  );
}

/* ================= Tafqit ================= */

export function Tafqit() {
  const { t, ui } = useTool();
  const f = t.tafqit;
  const [amount, setAmount] = useState<number | "">(15750.5);
  const [currency, setCurrency] = useState<Currency>("EGP");
  const [only, setOnly] = useState(true);
  const result = useMemo(() => {
    if (amount === "" || amount < 0 || amount >= 1e15) return null;
    return {
      ar: tafqit(amount, currency, only),
      en: englishAmount(amount, currency),
    };
  }, [amount, currency, only]);

  return (
    <div className="mt-8 grid grid-cols-1 items-start gap-5 md:grid-cols-[320px_minmax(0,1fr)]">
      <Panel>
        <NumberField
          label={f.amount}
          value={amount}
          onChange={setAmount}
          decimal
          step={100}
          incLabel={ui.increase}
          decLabel={ui.decrease}
        />
        <Choice
          label={f.currency}
          value={currency}
          onChange={setCurrency}
          options={(
            ["EGP", "SAR", "AED", "KWD", "USD", "EUR", "none"] as const
          ).map((c) => ({
            value: c,
            label: f.currencies[c],
          }))}
        />
        <Toggle label={f.only} checked={only} onChange={setOnly} />
      </Panel>
      <div className="space-y-4" aria-live="polite">
        {result ? (
          <>
            <Panel>
              <p className="text-sm font-bold text-stone-500">{f.arabic}</p>
              <p
                dir="rtl"
                lang="ar"
                className="font-display text-2xl leading-loose font-black"
              >
                {result.ar}
              </p>
              <CopyButton text={result.ar} />
            </Panel>
            <Panel>
              <p className="text-sm font-bold text-stone-500">{f.english}</p>
              <p
                dir="ltr"
                lang="en"
                className="text-lg leading-relaxed font-bold"
              >
                {result.en}
              </p>
              <CopyButton text={result.en} primary={false} />
            </Panel>
          </>
        ) : (
          <Empty text={f.empty} />
        )}
      </div>
    </div>
  );
}

/* ================= Hijri ↔ Gregorian ================= */

type Ymd = { y: number; m: number; d: number };
const UMQ = new Intl.DateTimeFormat("en-u-ca-islamic-umalqura-nu-latn", {
  day: "numeric",
  month: "numeric",
  year: "numeric",
  timeZone: "UTC",
});

function toHijri(ms: number): Ymd {
  const p = Object.fromEntries(
    UMQ.formatToParts(ms).map((x) => [x.type, x.value]),
  );
  return { y: parseInt(p.year), m: +p.month, d: +p.day };
}

/** Hijri (Umm al-Qura) → UTC ms, by estimating then checking nearby days. */
function fromHijri(h: Ymd): number | null {
  const days = (h.y - 1) * 354.36667 + (h.m - 1) * 29.5306 + (h.d - 1);
  const guess = Date.UTC(622, 6, 16) + Math.round(days) * 864e5;
  for (let off = 0; off <= 40; off++)
    for (const sign of [1, -1]) {
      const ms = guess + sign * off * 864e5;
      const x = toHijri(ms);
      if (x.y === h.y && x.m === h.m && x.d === h.d) return ms;
    }
  return null; // e.g. day 30 of a 29-day month
}

export function HijriConverter() {
  const { t, locale, ui } = useTool();
  const h = t.hijriConverter;
  const [mode, setMode] = useState<"g2h" | "h2g">("g2h");
  const [greg, setGreg] = useState("2026-03-20");
  const [hy, setHy] = useState<number | "">(1447);
  const [hm, setHm] = useState("9");
  const [hd, setHd] = useState<number | "">(1);

  let ms: number | null = null;
  let invalid = false;
  if (mode === "g2h") {
    const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(greg);
    if (m) ms = Date.UTC(+m[1], +m[2] - 1, +m[3]);
  } else if (hy !== "" && hd !== "") {
    if (hy < 1300 || hy > 1600) invalid = true;
    else {
      ms = fromHijri({ y: hy, m: +hm, d: hd });
      invalid = ms === null;
    }
  }

  const fmt = (cal: string, opts: Intl.DateTimeFormatOptions) =>
    new Intl.DateTimeFormat(`${intlLocale(locale)}-u-ca-${cal}`, {
      timeZone: "UTC",
      ...opts,
    });
  const inRange = ms !== null && toHijri(ms).y >= 1300 && toHijri(ms).y <= 1600;

  return (
    <div className="mt-8 grid grid-cols-1 items-start gap-5 md:grid-cols-2">
      <Panel>
        <Segmented
          label=""
          value={mode}
          onChange={setMode}
          options={[
            { value: "g2h", label: h.g2h },
            { value: "h2g", label: h.h2g },
          ]}
        />
        {mode === "g2h" ? (
          <TextField
            label={h.gregorian}
            type="date"
            dir="ltr"
            value={greg}
            onChange={(e) => setGreg(e.target.value)}
          />
        ) : (
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <NumberField
              label={h.day}
              value={hd}
              onChange={setHd}
              min={1}
              max={30}
              incLabel={ui.increase}
              decLabel={ui.decrease}
            />
            <Choice
              label={h.month}
              value={hm}
              onChange={setHm}
              options={h.months.map((name, i) => ({
                value: String(i + 1),
                label: name,
              }))}
            />
            <NumberField
              label={h.year}
              value={hy}
              onChange={setHy}
              min={1300}
              max={1600}
              incLabel={ui.increase}
              decLabel={ui.decrease}
            />
          </div>
        )}
        <p className="text-sm text-stone-500">{h.note}</p>
      </Panel>
      <div aria-live="polite">
        {invalid ? (
          <AlertBox kind="warn" title={h.invalid} />
        ) : ms !== null && inRange ? (
          <dl className="grid gap-3">
            <div className="flex flex-col-reverse rounded-2xl bg-coral p-5 text-white">
              <dt className="text-sm text-white/85">
                {mode === "g2h" ? h.hijri : h.gregorian}
              </dt>
              <dd className="font-display text-3xl font-black">
                {mode === "g2h"
                  ? fmt("islamic-umalqura", { dateStyle: "long" }).format(ms)
                  : fmt("gregory", { dateStyle: "long" }).format(ms)}
              </dd>
            </div>
            <div className="flex flex-col-reverse rounded-2xl border border-stone-200 bg-white p-4">
              <dt className="text-sm text-stone-500">{h.weekday}</dt>
              <dd className="font-display text-xl font-black">
                {fmt("gregory", { weekday: "long" }).format(ms)}
              </dd>
            </div>
            <div className="flex flex-col-reverse rounded-2xl border border-stone-200 bg-white p-4">
              <dt className="text-sm text-stone-500">{h.numeric}</dt>
              <dd
                dir="ltr"
                className="text-end font-display text-xl font-black"
              >
                {mode === "g2h"
                  ? fmt("islamic-umalqura", {
                      day: "2-digit",
                      month: "2-digit",
                      year: "numeric",
                    }).format(ms)
                  : fmt("gregory", {
                      day: "2-digit",
                      month: "2-digit",
                      year: "numeric",
                    }).format(ms)}
              </dd>
            </div>
          </dl>
        ) : (
          <Empty text={h.empty} />
        )}
      </div>
    </div>
  );
}

/* ================= Text diff ================= */

const noop = () => () => {};

export function TextDiff() {
  const { t, locale } = useTool();
  const d = t.textDiff;
  const [a, setA] = useState(
    "أدواتي موقع أدوات مجانية.\nكل الأدوات بتشتغل على السيرفر.\nسهل وسريع.",
  );
  const [b, setB] = useState(
    "أدواتي موقع أدوات مجانية وسريعة.\nأغلب الأدوات بتشتغل داخل المتصفح.\nسهل وسريع.",
  );
  const [mode, setMode] = useState<"words" | "lines" | "chars">("words");
  // the diff library reads the clock, so it only runs in the browser
  const mounted = useSyncExternalStore(
    noop,
    () => true,
    () => false,
  );
  const parts = useMemo(() => {
    if (!mounted) return [];
    if (mode === "lines") return diffLines(a, b);
    if (mode === "chars") return diffChars(a, b);
    // Intl's segmenter knows Arabic word boundaries; the default tokenizer doesn't
    return diffWords(a, b, {
      intlSegmenter: new Intl.Segmenter(intlLocale(locale), {
        granularity: "word",
      }),
    });
  }, [a, b, mode, mounted, locale]);
  const count = (pick: "added" | "removed") =>
    parts.filter((p) => p[pick]).reduce((s, p) => s + (p.count ?? 1), 0);
  const same = mounted && parts.every((p) => !p.added && !p.removed);

  return (
    <div className="mt-8 space-y-4">
      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        <TextArea
          label={d.original}
          rows={8}
          dir="auto"
          value={a}
          onChange={(e) => setA(e.target.value)}
        />
        <TextArea
          label={d.changed}
          rows={8}
          dir="auto"
          value={b}
          onChange={(e) => setB(e.target.value)}
        />
      </div>
      <Panel>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <Segmented
            label=""
            value={mode}
            onChange={setMode}
            options={[
              { value: "words", label: d.words },
              { value: "lines", label: d.lines },
              { value: "chars", label: d.chars },
            ]}
          />
          {!same && (
            <p className="flex gap-3 text-sm font-bold">
              <span className="rounded-full bg-teal-50 px-3 py-1 text-teal-700">
                {fill(d.added, { n: formatNumber(locale, count("added")) })}
              </span>
              <span className="rounded-full bg-red-50 px-3 py-1 text-red-700">
                {fill(d.removed, { n: formatNumber(locale, count("removed")) })}
              </span>
            </p>
          )}
        </div>
        {same ? (
          <AlertBox kind="success" title={d.same} />
        ) : (
          <div
            dir="auto"
            className="rounded-2xl bg-stone-50 p-4 leading-loose whitespace-pre-wrap"
            aria-live="polite"
          >
            {parts.map((p, i) =>
              p.added ? (
                <ins
                  key={i}
                  className="rounded bg-teal-100 text-teal-900 no-underline"
                >
                  {p.value}
                </ins>
              ) : p.removed ? (
                <del key={i} className="rounded bg-red-100 text-red-800">
                  {p.value}
                </del>
              ) : (
                <span key={i}>{p.value}</span>
              ),
            )}
          </div>
        )}
      </Panel>
    </div>
  );
}

/* ================= Case converter ================= */

const words = (s: string) =>
  s
    .replace(/([a-z\d])([A-Z])/g, "$1 $2")
    .split(/[^\p{L}\p{N}]+/u)
    .filter(Boolean);

const CASES = {
  upper: (s: string) => s.toUpperCase(),
  lower: (s: string) => s.toLowerCase(),
  title: (s: string) =>
    s
      .toLowerCase()
      .replace(/(^|[\s\-("'])(\p{L})/gu, (_, a, b) => a + b.toUpperCase()),
  sentence: (s: string) =>
    s
      .toLowerCase()
      .replace(/(^\s*|[.!?؟]\s+)(\p{L})/gu, (_, a, b) => a + b.toUpperCase()),
  camel: (s: string) =>
    words(s)
      .map((w, i) =>
        i ? w[0].toUpperCase() + w.slice(1).toLowerCase() : w.toLowerCase(),
      )
      .join(""),
  snake: (s: string) =>
    words(s)
      .map((w) => w.toLowerCase())
      .join("_"),
  kebab: (s: string) =>
    words(s)
      .map((w) => w.toLowerCase())
      .join("-"),
} as const;
type CaseKey = keyof typeof CASES;

export function CaseConverter() {
  const { t } = useTool();
  const [input, setInput] = useState(
    "Free online tools for PDFs, images and more. try them now!",
  );
  const [kind, setKind] = useState<CaseKey>("title");
  const output = CASES[kind](input);
  return (
    <InOut
      options={
        <div
          className="flex flex-wrap gap-2"
          role="group"
          aria-label={t.caseConverter.kind}
        >
          {(Object.keys(CASES) as CaseKey[]).map((k) => (
            <button
              key={k}
              type="button"
              aria-pressed={kind === k}
              onClick={() => setKind(k)}
              className={cn(
                "h-10 rounded-full border-2 px-4 font-bold transition",
                kind === k
                  ? "border-ink bg-ink text-white"
                  : "border-stone-200 bg-white hover:border-ink",
              )}
              dir="ltr"
            >
              {t.caseConverter.cases[k]}
            </button>
          ))}
        </div>
      }
      input={input}
      setInput={setInput}
      output={output}
      inputDir="ltr"
      outputDir="ltr"
    />
  );
}

/* ================= Remove duplicate lines ================= */

export function RemoveDuplicates() {
  const { t, locale } = useTool();
  const r = t.removeDuplicates;
  const [input, setInput] = useState(
    "أحمد\nمحمد\nسارة\nأحمد\n  محمد  \n\nليلى\nسارة",
  );
  const [ignoreCase, setIgnoreCase] = useState(true);
  const [trim, setTrim] = useState(true);
  const [dropEmpty, setDropEmpty] = useState(true);
  const [sort, setSort] = useState<"keep" | "asc" | "desc">("keep");

  const { output, removed } = useMemo(() => {
    const seen = new Set<string>();
    const lines = input.split(/\r?\n/);
    const out: string[] = [];
    for (const raw of lines) {
      const line = trim ? raw.trim() : raw;
      if (dropEmpty && !line.trim()) continue;
      const key = ignoreCase ? line.toLocaleLowerCase() : line;
      if (seen.has(key)) continue;
      seen.add(key);
      out.push(line);
    }
    if (sort !== "keep") {
      const coll = new Intl.Collator(intlLocale(locale), {
        sensitivity: "base",
        numeric: true,
      });
      out.sort((x, y) => coll.compare(x, y) * (sort === "asc" ? 1 : -1));
    }
    return { output: out.join("\n"), removed: lines.length - out.length };
  }, [input, ignoreCase, trim, dropEmpty, sort, locale]);

  return (
    <InOut
      options={
        <div className="grid gap-3 sm:grid-cols-2">
          <Toggle
            label={r.ignoreCase}
            checked={ignoreCase}
            onChange={setIgnoreCase}
          />
          <Toggle label={r.trim} checked={trim} onChange={setTrim} />
          <Toggle
            label={r.dropEmpty}
            checked={dropEmpty}
            onChange={setDropEmpty}
          />
          <Choice
            label={r.sort}
            value={sort}
            onChange={setSort}
            options={[
              { value: "keep", label: r.keep },
              { value: "asc", label: r.asc },
              { value: "desc", label: r.desc },
            ]}
          />
        </div>
      }
      input={input}
      setInput={setInput}
      output={output}
      note={fill(r.result, { n: formatNumber(locale, removed) })}
    />
  );
}

/* ================= Arabic placeholder text ================= */

// Original word bank (everyday Modern Standard Arabic), not taken from any text.
const BANK = (
  "الموقع الخدمة التصميم الفكرة المشروع الصفحة المحتوى العميل الفريق التجربة الحل الوقت " +
  "المستخدم الشاشة النص الصورة اللون الشكل المساحة التفاصيل الخطة الهدف الطريقة النتيجة " +
  "يقدم يساعد يعرض يوفر يجمع يبني يشرح يسهل يربط يتيح يدعم يضيف يختار يحسن ينظم يقرب " +
  "بسيط واضح سريع جديد حديث مريح جميل متكامل مرن مناسب هادئ دقيق عملي أنيق مختلف مفيد " +
  "في على من إلى مع بين حول عبر داخل خلال قبل بعد كل بعض دائما أيضا ثم حتى لكن " +
  "التطبيق الرسالة الزائر القائمة الزر العنوان الفقرة القسم الواجهة المنتج السوق المدينة " +
  "الصباح اليوم الطريق البيت الكتاب الحديقة الشارع المكتب الجامعة الرحلة البحر السماء"
).split(" ");

/** Small seeded PRNG so the text is stable between server and browser. */
function rng(seed: number) {
  return () => {
    seed |= 0;
    seed = (seed + 0x6d2b79f5) | 0;
    let x = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    x = (x + Math.imul(x ^ (x >>> 7), 61 | x)) ^ x;
    return ((x ^ (x >>> 14)) >>> 0) / 4294967296;
  };
}

function lorem(
  kind: "paragraphs" | "sentences" | "words",
  n: number,
  seed: number,
) {
  const r = rng(seed);
  const pick = () => BANK[Math.floor(r() * BANK.length)];
  const between = (a: number, b: number) => a + Math.floor(r() * (b - a + 1));
  const sentence = () => {
    const len = between(6, 13);
    const ws = Array.from({ length: len }, pick);
    if (len > 8) ws[between(3, len - 4)] += "،";
    return `${ws.join(" ")}.`;
  };
  if (kind === "words") return Array.from({ length: n }, pick).join(" ");
  if (kind === "sentences")
    return Array.from({ length: n }, sentence).join(" ");
  return Array.from({ length: n }, () =>
    Array.from({ length: between(3, 5) }, sentence).join(" "),
  ).join("\n\n");
}

export function LoremArabic() {
  const { t, ui } = useTool();
  const l = t.loremArabic;
  const [kind, setKind] = useState<"paragraphs" | "sentences" | "words">(
    "paragraphs",
  );
  const [count, setCount] = useState<number | "">(3);
  const [seed, setSeed] = useState(1);
  const text = lorem(kind, count === "" ? 1 : Math.max(1, count), seed);
  return (
    <div className="mt-8 space-y-4">
      <Panel>
        <div className="grid grid-cols-1 items-end gap-3 sm:grid-cols-[minmax(0,1fr)_200px_auto]">
          <Segmented
            label={l.kind}
            value={kind}
            onChange={setKind}
            options={[
              { value: "paragraphs", label: l.paragraphs },
              { value: "sentences", label: l.sentences },
              { value: "words", label: l.words },
            ]}
          />
          <NumberField
            label={l.count}
            value={count}
            onChange={setCount}
            min={1}
            max={kind === "words" ? 2000 : 50}
            incLabel={ui.increase}
            decLabel={ui.decrease}
          />
          <button
            type="button"
            className={btn()}
            onClick={() => setSeed((s) => s + 1)}
          >
            <RefreshCw className="size-4" aria-hidden="true" /> {l.regenerate}
          </button>
        </div>
      </Panel>
      <TextArea
        aria-label={t.text.output}
        rows={12}
        dir="rtl"
        lang="ar"
        readOnly
        value={text}
      />
      <CopyButton text={text} />
    </div>
  );
}

/* ================= Arabic keyboard ================= */

// Standard Arabic (101) layout: the key under each Latin letter.
const LAYOUT: Record<string, string> = {
  "`": "ذ",
  q: "ض",
  w: "ص",
  e: "ث",
  r: "ق",
  t: "ف",
  y: "غ",
  u: "ع",
  i: "ه",
  o: "خ",
  p: "ح",
  "[": "ج",
  "]": "د",
  a: "ش",
  s: "س",
  d: "ي",
  f: "ب",
  g: "ل",
  h: "ا",
  j: "ت",
  k: "ن",
  l: "م",
  ";": "ك",
  "'": "ط",
  z: "ئ",
  x: "ء",
  c: "ؤ",
  v: "ر",
  b: "لا",
  n: "ى",
  m: "ة",
  ",": "و",
  ".": "ز",
  "/": "ظ",
  Q: "َ",
  W: "ً",
  E: "ُ",
  R: "ٌ",
  T: "لإ",
  Y: "إ",
  U: "‘",
  I: "÷",
  O: "×",
  P: "؛",
  A: "ِ",
  S: "ٍ",
  G: "لأ",
  H: "أ",
  J: "ـ",
  K: "،",
  L: "/",
  Z: "~",
  X: "ْ",
  B: "لآ",
  N: "آ",
  M: "’",
  "?": "؟",
};
const ROWS = [
  "١٢٣٤٥٦٧٨٩٠".split(""),
  ["ض", "ص", "ث", "ق", "ف", "غ", "ع", "ه", "خ", "ح", "ج", "د"],
  ["ش", "س", "ي", "ب", "ل", "ا", "ت", "ن", "م", "ك", "ط", "ذ"],
  ["ئ", "ء", "ؤ", "ر", "لا", "ى", "ة", "و", "ز", "ظ"],
  ["أ", "إ", "آ", "َ", "ُ", "ِ", "ً", "ّ", "ْ", "،", "؛", "؟"],
];

export function ArabicKeyboard() {
  const { t } = useTool();
  const k = t.arabicKeyboard;
  const [text, setText] = useState("");
  const [mapKeys, setMapKeys] = useState(true);
  const area = useRef<HTMLTextAreaElement>(null);

  // caret to restore after the next render; applied before the next keystroke arrives
  const caret = useRef<{ pos: number; focus: boolean } | null>(null);
  useLayoutEffect(() => {
    const el = area.current;
    if (!el || !caret.current) return;
    if (caret.current.focus) el.focus();
    el.setSelectionRange(caret.current.pos, caret.current.pos);
    caret.current = null;
  });

  const insert = (s: string, focus = true) => {
    const el = area.current;
    const start = el?.selectionStart ?? text.length;
    const end = el?.selectionEnd ?? text.length;
    setText(text.slice(0, start) + s + text.slice(end));
    caret.current = { pos: start + s.length, focus };
  };
  const backspace = () => {
    const el = area.current;
    const start = el?.selectionStart ?? text.length;
    const end = el?.selectionEnd ?? text.length;
    if (start !== end) {
      setText(text.slice(0, start) + text.slice(end));
      caret.current = { pos: start, focus: true };
    } else if (start > 0) {
      const head = [...text.slice(0, start)].slice(0, -1).join("");
      setText(head + text.slice(end));
      caret.current = { pos: head.length, focus: true };
    }
  };

  const onKeyDown = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if (!mapKeys || e.ctrlKey || e.metaKey || e.altKey) return;
    const ch = LAYOUT[e.key];
    if (ch) {
      e.preventDefault();
      insert(ch, false);
    }
  };

  const key =
    "h-11 min-w-0 rounded-xl border border-stone-200 bg-white text-lg font-bold shadow-[0_2px_0_#e7e5e4] transition active:translate-y-px hover:border-ink";

  return (
    <div className="mt-8 space-y-4">
      <TextArea
        ref={area}
        aria-label={k.area}
        rows={6}
        dir="rtl"
        lang="ar"
        placeholder={k.placeholder}
        value={text}
        onChange={(e) => setText(e.target.value)}
        onKeyDown={onKeyDown}
        className="text-xl!"
      />
      <Toggle label={k.mapKeys} checked={mapKeys} onChange={setMapKeys} />
      <div
        dir="rtl"
        className="space-y-1.5 rounded-3xl border border-stone-200 bg-stone-50 p-2 sm:p-3"
      >
        {ROWS.map((row, i) => (
          <div
            key={i}
            className="grid gap-1.5"
            style={{
              gridTemplateColumns: `repeat(${row.length}, minmax(0, 1fr))`,
            }}
          >
            {row.map((c) => (
              <button
                key={c}
                type="button"
                className={key}
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => insert(c)}
                aria-label={c}
              >
                {/[ً-ْ]/.test(c) ? `ـ${c}` : c}
              </button>
            ))}
          </div>
        ))}
        <div className="grid grid-cols-[minmax(0,1fr)_minmax(0,4fr)_minmax(0,1fr)] gap-1.5">
          <button
            type="button"
            className={key}
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => insert("\n")}
            aria-label={k.enter}
          >
            ↵
          </button>
          <button
            type="button"
            className={key}
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => insert(" ")}
            aria-label={k.space}
          >
            <Space className="mx-auto size-5" aria-hidden="true" />
          </button>
          <button
            type="button"
            className={key}
            onMouseDown={(e) => e.preventDefault()}
            onClick={backspace}
            aria-label={k.backspace}
          >
            <Delete
              className="mx-auto size-5 rtl:-scale-x-100"
              aria-hidden="true"
            />
          </button>
        </div>
      </div>
      <div className="flex flex-wrap gap-2">
        <CopyButton text={text} />
        <button
          type="button"
          className={btn()}
          disabled={!text}
          onClick={() => setText("")}
        >
          {t.common.clear}
        </button>
      </div>
      <p className="flex items-center gap-2 text-sm text-stone-500">
        <ArrowLeftRight className="size-4" aria-hidden="true" /> {k.tip}
      </p>
    </div>
  );
}
