"use client";

import { useEffect, useMemo, useState, useSyncExternalStore } from "react";
import { Pause, Play, Square } from "lucide-react";
import { Select, Segmented } from "@/components/ui/choice";
import { RangeField, TextArea } from "@/components/ui/fields";
import { AlertBox } from "@/components/ui/toast";
import { useTool } from "@/components/tools/tool-context";
import { cn } from "@/lib/cn";
import { btn, CopyButton, Panel } from "./shared";

/* ================= Franco (Arabizi) → Arabic ================= */

/** Common words whose spelling the letter rules can't guess. */
const WORDS: Record<string, string> = {
  ana: "أنا",
  enta: "إنت",
  inta: "إنت",
  enty: "إنتي",
  enti: "إنتي",
  inti: "إنتي",
  howa: "هو",
  huwa: "هو",
  heya: "هي",
  hiya: "هي",
  e7na: "إحنا",
  ehna: "إحنا",
  ento: "إنتو",
  entom: "إنتم",
  homa: "هما",
  keda: "كده",
  kda: "كده",
  kdh: "كده",
  ezay: "إزاي",
  ezzay: "إزاي",
  ezayak: "إزيك",
  ezayek: "إزيك",
  izzayak: "إزيك",
  eh: "إيه",
  eih: "إيه",
  leh: "ليه",
  leih: "ليه",
  fen: "فين",
  feen: "فين",
  emta: "إمتى",
  imta: "إمتى",
  mesh: "مش",
  msh: "مش",
  mish: "مش",
  la: "لا",
  la2: "لأ",
  aywa: "أيوه",
  aiwa: "أيوه",
  ah: "آه",
  aah: "آه",
  tamam: "تمام",
  tmam: "تمام",
  kwayes: "كويس",
  kowayes: "كويس",
  kwais: "كويس",
  "7elw": "حلو",
  "7elwa": "حلوة",
  shokran: "شكرا",
  shukran: "شكرا",
  inshallah: "إن شاء الله",
  insha2allah: "إن شاء الله",
  isa: "إن شاء الله",
  mashallah: "ما شاء الله",
  alhamdulillah: "الحمد لله",
  el7amdulillah: "الحمد لله",
  ya3ni: "يعني",
  yaani: "يعني",
  delwa2ty: "دلوقتي",
  dlw2ty: "دلوقتي",
  delwa2ti: "دلوقتي",
  bokra: "بكرة",
  bukra: "بكرة",
  enharda: "النهارده",
  ennaharda: "النهارده",
  embare7: "امبارح",
  mbare7: "امبارح",
  "3ayez": "عايز",
  "3ayz": "عايز",
  "3awez": "عاوز",
  "3awz": "عاوز",
  "3ayza": "عايزة",
  "3amel": "عامل",
  "3amla": "عاملة",
  "7abibi": "حبيبي",
  habibi: "حبيبي",
  "7abibti": "حبيبتي",
  salam: "سلام",
  ahlan: "أهلا",
  w: "و",
  wa: "و",
  ya: "يا",
  fe: "في",
  fi: "في",
  fy: "في",
  men: "من",
  mn: "من",
  min: "من",
  "3ala": "على",
  "3la": "على",
  ma3a: "مع",
  m3a: "مع",
  kol: "كل",
  kul: "كل",
  "7aga": "حاجة",
  wallahi: "والله",
  wallah: "والله",
  yalla: "يلا",
  yala: "يلا",
  ok: "أوكي",
  okay: "أوكي",
  sorry: "سوري",
  merci: "ميرسي",
  bas: "بس",
  ba2a: "بقى",
  lessa: "لسه",
  lsa: "لسه",
  "3arabi": "عربي",
  masr: "مصر",
  "3amlen": "عاملين",
  izzay: "إزاي",
  tab: "طب",
  tayeb: "طيب",
  "6ayeb": "طيب",
};

const DIGRAPHS: [string, string][] = [
  ["3'", "غ"],
  ["7'", "خ"],
  ["9'", "ض"],
  ["6'", "ظ"],
  ["sh", "ش"],
  ["ch", "ش"],
  ["kh", "خ"],
  ["gh", "غ"],
  ["th", "ث"],
  ["dh", "ذ"],
  ["aa", "ا"],
  ["ee", "ي"],
  ["ii", "ي"],
  ["oo", "و"],
  ["ou", "و"],
  ["uu", "و"],
  ["ei", "ي"],
  ["ai", "اي"],
];

const SINGLE: Record<string, string> = {
  "2": "ء",
  "3": "ع",
  "4": "ذ",
  "5": "خ",
  "6": "ط",
  "7": "ح",
  "8": "ق",
  "9": "ص",
  b: "ب",
  p: "ب",
  t: "ت",
  g: "ج",
  j: "ج",
  d: "د",
  r: "ر",
  z: "ز",
  s: "س",
  f: "ف",
  v: "ف",
  q: "ق",
  k: "ك",
  c: "ك",
  l: "ل",
  m: "م",
  n: "ن",
  h: "ه",
  w: "و",
  y: "ي",
  x: "كس",
};

function francoWord(word: string) {
  const w = word.toLowerCase();
  if (WORDS[w]) return WORDS[w];
  let out = "";
  let i = 0;
  if (w.startsWith("el") && w.length > 3) {
    out = "ال";
    i = 2;
  }
  while (i < w.length) {
    const two = w.slice(i, i + 2);
    const pair = DIGRAPHS.find(([k]) => k === two);
    if (pair) {
      out += pair[1];
      i += 2;
      continue;
    }
    const ch = w[i];
    const first = i === 0;
    const last = i === w.length - 1;
    if (ch === "a" || ch === "e") {
      // short vowels are usually not written, except at the edges of a word
      if (first) out += ch === "a" ? "أ" : "إ";
      else if (last) out += ch === "a" ? "ا" : "ه";
    } else if (ch === "i") out += first ? "إ" : "ي";
    else if (ch === "o" || ch === "u") out += first ? "أو" : "و";
    else if (ch === "2" && first) out += "أ";
    else if (w[i + 1] === ch && SINGLE[ch]) {
      out += SINGLE[ch]; // doubled letter written once
      i++;
    } else out += SINGLE[ch] ?? ch;
    i++;
  }
  return out;
}

export function francoToArabic(text: string) {
  // words are runs of Latin letters, digits used as letters, and the ' marks
  return text
    .replace(/[a-z0-9']+/gi, (word) =>
      /^\d+$/.test(word) ? word : francoWord(word),
    )
    .replace(/\?/g, "؟")
    .replace(/,/g, "،")
    .replace(/;/g, "؛");
}

export function FrancoToArabic() {
  const { t } = useTool();
  const f = t.francoToArabic;
  const [input, setInput] = useState(f.sample);
  const auto = useMemo(() => francoToArabic(input), [input]);
  const [edited, setEdited] = useState<string | null>(null);
  const out = edited ?? auto;
  return (
    <div className="mt-8 grid grid-cols-1 gap-4 md:grid-cols-2">
      <TextArea
        label={f.input}
        rows={10}
        dir="ltr"
        value={input}
        onChange={(e) => {
          setInput(e.target.value);
          setEdited(null);
        }}
      />
      <div className="space-y-3">
        <TextArea
          label={f.output}
          rows={10}
          dir="rtl"
          value={out}
          onChange={(e) => setEdited(e.target.value)}
        />
        <CopyButton text={out} />
        <p className="text-sm text-stone-500">{f.hint}</p>
      </div>
    </div>
  );
}

/* ================= Text to speech ================= */

function useVoices() {
  return useSyncExternalStore(
    (cb) => {
      if (typeof speechSynthesis === "undefined") return () => {};
      speechSynthesis.addEventListener("voiceschanged", cb);
      return () => speechSynthesis.removeEventListener("voiceschanged", cb);
    },
    () => (typeof speechSynthesis === "undefined" ? EMPTY : cachedVoices()),
    () => EMPTY,
  );
}
const EMPTY: SpeechSynthesisVoice[] = [];
let lastVoices: SpeechSynthesisVoice[] = EMPTY;
function cachedVoices() {
  const v = speechSynthesis.getVoices();
  // same array identity while the list hasn't changed, so React doesn't loop
  if (v.length !== lastVoices.length || v.some((x, i) => x !== lastVoices[i]))
    lastVoices = v;
  return lastVoices;
}

export function TextToSpeech() {
  const { t, locale } = useTool();
  const s = t.textToSpeech;
  const voices = useVoices();
  const [text, setText] = useState(s.sample);
  const [lang, setLang] = useState<"ar" | "en" | "all">(locale);
  const [voice, setVoice] = useState("");
  const [rate, setRate] = useState(100);
  const [pitch, setPitch] = useState(100);
  const [state, setState] = useState<"idle" | "speaking" | "paused">("idle");
  const supported =
    typeof window === "undefined" || "speechSynthesis" in window;
  const list = voices.filter(
    (v) => lang === "all" || v.lang.toLowerCase().startsWith(lang),
  );
  const chosen = list.find((v) => v.voiceURI === voice) ?? list[0];
  useEffect(
    () => () =>
      void (typeof speechSynthesis !== "undefined" && speechSynthesis.cancel()),
    [],
  );
  const speak = () => {
    speechSynthesis.cancel();
    const u = new SpeechSynthesisUtterance(text);
    if (chosen) {
      u.voice = chosen;
      u.lang = chosen.lang;
    } else u.lang = lang === "ar" ? "ar-SA" : "en-US";
    u.rate = rate / 100;
    u.pitch = pitch / 100;
    u.onend = u.onerror = () => setState("idle");
    speechSynthesis.speak(u);
    setState("speaking");
  };
  if (!supported)
    return (
      <div className="mt-8">
        <AlertBox kind="warn" title={s.unsupported} />
      </div>
    );
  return (
    <div className="mt-8 grid grid-cols-1 items-start gap-5 lg:grid-cols-[minmax(0,1fr)_320px]">
      <TextArea
        label={s.text}
        rows={12}
        dir="auto"
        value={text}
        onChange={(e) => setText(e.target.value)}
      />
      <aside className="space-y-4 rounded-3xl border border-stone-200 bg-white p-5">
        <Segmented
          label={s.lang}
          value={lang}
          onChange={setLang}
          options={[
            { value: "ar", label: s.ar },
            { value: "en", label: s.en },
            { value: "all", label: s.all },
          ]}
        />
        {list.length ? (
          <Select
            label={s.voice}
            value={chosen?.voiceURI ?? ""}
            onChange={setVoice}
            options={list.map((v) => ({
              value: v.voiceURI,
              label: `${v.name} (${v.lang})`,
            }))}
          />
        ) : (
          <AlertBox kind="warn" title={s.noVoice} message={s.noVoiceMsg} />
        )}
        <RangeField
          label={s.rate}
          value={rate}
          onChange={setRate}
          min={50}
          max={200}
          step={10}
          unit="%"
        />
        <RangeField
          label={s.pitch}
          value={pitch}
          onChange={setPitch}
          min={50}
          max={150}
          step={10}
          unit="%"
        />
        <div className="flex gap-2">
          {state === "idle" ? (
            <button
              type="button"
              className={cn(btn(true), "flex-1")}
              disabled={!text.trim()}
              onClick={speak}
            >
              <Play className="size-5" aria-hidden="true" /> {s.play}
            </button>
          ) : (
            <>
              <button
                type="button"
                className={cn(btn(true), "flex-1")}
                onClick={() => {
                  if (state === "paused") {
                    speechSynthesis.resume();
                    setState("speaking");
                  } else {
                    speechSynthesis.pause();
                    setState("paused");
                  }
                }}
              >
                {state === "paused" ? (
                  <Play className="size-5" aria-hidden="true" />
                ) : (
                  <Pause className="size-5" aria-hidden="true" />
                )}
                {state === "paused" ? s.resume : s.pause}
              </button>
              <button
                type="button"
                className={btn()}
                aria-label={s.stop}
                onClick={() => {
                  speechSynthesis.cancel();
                  setState("idle");
                }}
              >
                <Square className="size-4" aria-hidden="true" />
              </button>
            </>
          )}
        </div>
        <Panel className="border-0 bg-stone-50 p-3">
          <p className="text-sm text-stone-500">{s.hint}</p>
        </Panel>
      </aside>
    </div>
  );
}
