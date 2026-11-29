/**
 * Tafqit: amounts in Arabic words, in the style used on cheques and invoices
 * ("فقط خمسة آلاف ومائتان وخمسون جنيهًا مصريًا لا غير").
 * Handles gender agreement, dual forms, and the noun forms that follow a number
 * (3–10 plural, 11–99 singular accusative, otherwise singular).
 */

type Forms = {
  one: string; // جنيه
  two: string; // جنيهان
  plural: string; // جنيهات
  acc: string; // جنيهًا
  fem?: boolean;
};

const ONES_M = [
  "",
  "واحد",
  "اثنان",
  "ثلاثة",
  "أربعة",
  "خمسة",
  "ستة",
  "سبعة",
  "ثمانية",
  "تسعة",
];
const ONES_F = [
  "",
  "واحدة",
  "اثنتان",
  "ثلاث",
  "أربع",
  "خمس",
  "ست",
  "سبع",
  "ثماني",
  "تسع",
];
const TENS = [
  "",
  "عشرة",
  "عشرون",
  "ثلاثون",
  "أربعون",
  "خمسون",
  "ستون",
  "سبعون",
  "ثمانون",
  "تسعون",
];
const HUNDREDS = [
  "",
  "مائة",
  "مائتان",
  "ثلاثمائة",
  "أربعمائة",
  "خمسمائة",
  "ستمائة",
  "سبعمائة",
  "ثمانمائة",
  "تسعمائة",
];

const SCALES: Forms[] = [
  { one: "ألف", two: "ألفان", plural: "آلاف", acc: "ألفًا" },
  { one: "مليون", two: "مليونان", plural: "ملايين", acc: "مليونًا" },
  { one: "مليار", two: "ملياران", plural: "مليارات", acc: "مليارًا" },
  { one: "تريليون", two: "تريليونان", plural: "تريليونات", acc: "تريليونًا" },
];

/** 1–99 */
function below100(n: number, fem: boolean): string {
  const ones = fem ? ONES_F : ONES_M;
  if (n < 10) return ones[n];
  if (n === 10) return fem ? "عشر" : "عشرة";
  if (n === 11) return fem ? "إحدى عشرة" : "أحد عشر";
  if (n === 12) return fem ? "اثنتا عشرة" : "اثنا عشر";
  if (n < 20) return `${ones[n - 10]} ${fem ? "عشرة" : "عشر"}`;
  const o = n % 10;
  return o ? `${ones[o]} و${TENS[Math.floor(n / 10)]}` : TENS[n / 10];
}

/** 1–999 */
function below1000(n: number, fem: boolean): string {
  const h = Math.floor(n / 100);
  const r = n % 100;
  const parts = [];
  if (h) parts.push(HUNDREDS[h]);
  if (r) parts.push(below100(r, fem));
  return parts.join(" و");
}

/** A number followed by the noun it counts, with the right noun form. */
function counted(
  n: number,
  forms: Forms,
  opts: { sayOne?: boolean } = {},
): string {
  const fem = !!forms.fem;
  if (n === 1)
    return opts.sayOne ? `${forms.one} ${fem ? "واحدة" : "واحد"}` : forms.one;
  if (n === 2) return forms.two;
  const tail = n % 100;
  // a number ending in a dual or a scale word goes into construct before the noun:
  // مائتان → مائتا، ألفان → ألفا، أحد عشر ألفًا → أحد عشر ألف
  const w = numberWords(n, fem)
    .replace(/مائتان$/, "مائتا")
    .replace(/(ألف|مليون|مليار|تريليون)ان$/, "$1ا")
    .replace(/(ألف|مليون|مليار|تريليون)ًا$/, "$1");
  if (tail >= 3 && tail <= 10) return `${w} ${forms.plural}`;
  if (tail >= 11) return `${w} ${forms.acc}`;
  return `${w} ${forms.one}`;
}

/** Any non-negative integer up to the trillions, in Arabic words. */
export function numberWords(n: number, fem = false): string {
  if (!Number.isSafeInteger(n) || n < 0) throw new RangeError("out of range");
  if (n === 0) return "صفر";
  const groups: number[] = [];
  for (let x = n; x > 0; x = Math.floor(x / 1000)) groups.push(x % 1000);
  const parts: string[] = [];
  for (let i = groups.length - 1; i >= 0; i--) {
    const g = groups[i];
    if (!g) continue;
    parts.push(i === 0 ? below1000(g, fem) : counted(g, SCALES[i - 1]));
  }
  return parts.join(" و");
}

export type Currency = "EGP" | "SAR" | "AED" | "KWD" | "USD" | "EUR" | "none";

const CURRENCIES: Record<
  Exclude<Currency, "none">,
  { main: Forms; sub: Forms; subUnits: number }
> = {
  EGP: {
    main: {
      one: "جنيه مصري",
      two: "جنيهان مصريان",
      plural: "جنيهات مصرية",
      acc: "جنيهًا مصريًا",
    },
    sub: { one: "قرش", two: "قرشان", plural: "قروش", acc: "قرشًا" },
    subUnits: 100,
  },
  SAR: {
    main: {
      one: "ريال سعودي",
      two: "ريالان سعوديان",
      plural: "ريالات سعودية",
      acc: "ريالًا سعوديًا",
    },
    sub: {
      one: "هللة",
      two: "هللتان",
      plural: "هللات",
      acc: "هللة",
      fem: true,
    },
    subUnits: 100,
  },
  AED: {
    main: {
      one: "درهم إماراتي",
      two: "درهمان إماراتيان",
      plural: "دراهم إماراتية",
      acc: "درهمًا إماراتيًا",
    },
    sub: { one: "فلس", two: "فلسان", plural: "فلوس", acc: "فلسًا" },
    subUnits: 100,
  },
  KWD: {
    main: {
      one: "دينار كويتي",
      two: "ديناران كويتيان",
      plural: "دنانير كويتية",
      acc: "دينارًا كويتيًا",
    },
    sub: { one: "فلس", two: "فلسان", plural: "فلوس", acc: "فلسًا" },
    subUnits: 1000,
  },
  USD: {
    main: {
      one: "دولار أمريكي",
      two: "دولاران أمريكيان",
      plural: "دولارات أمريكية",
      acc: "دولارًا أمريكيًا",
    },
    sub: { one: "سنت", two: "سنتان", plural: "سنتات", acc: "سنتًا" },
    subUnits: 100,
  },
  EUR: {
    main: { one: "يورو", two: "يورو", plural: "يورو", acc: "يورو" },
    sub: { one: "سنت", two: "سنتان", plural: "سنتات", acc: "سنتًا" },
    subUnits: 100,
  },
};

export const subUnitsOf = (c: Currency) =>
  c === "none" ? 100 : CURRENCIES[c].subUnits;

/**
 * `amount` as written on a cheque. `onlyWrap` adds "فقط … لا غير".
 * Without a currency, decimals are read digit-group-wise after "فاصلة".
 */
export function tafqit(
  amount: number,
  currency: Currency,
  onlyWrap = true,
): string {
  if (!Number.isFinite(amount) || amount < 0)
    throw new RangeError("out of range");
  let text: string;
  if (currency === "none") {
    const [int, dec = ""] = amount.toString().split(".");
    text = numberWords(Number(int));
    if (dec) text += ` فاصلة ${numberWords(Number(dec))}`;
  } else {
    const { main, sub, subUnits } = CURRENCIES[currency];
    let int = Math.floor(amount);
    let frac = Math.round((amount - int) * subUnits);
    if (frac === subUnits) {
      int += 1;
      frac = 0;
    }
    const parts = [];
    if (int || !frac)
      parts.push(
        int ? counted(int, main, { sayOne: true }) : `صفر ${main.one}`,
      );
    if (frac) parts.push(counted(frac, sub, { sayOne: true }));
    text = parts.join(" و");
  }
  return onlyWrap ? `فقط ${text} لا غير` : text;
}

/* ---------- English, for bilingual invoices ---------- */

const EN_ONES = [
  "",
  "one",
  "two",
  "three",
  "four",
  "five",
  "six",
  "seven",
  "eight",
  "nine",
  "ten",
  "eleven",
  "twelve",
  "thirteen",
  "fourteen",
  "fifteen",
  "sixteen",
  "seventeen",
  "eighteen",
  "nineteen",
];
const EN_TENS = [
  "",
  "",
  "twenty",
  "thirty",
  "forty",
  "fifty",
  "sixty",
  "seventy",
  "eighty",
  "ninety",
];
const EN_SCALES = ["", "thousand", "million", "billion", "trillion"];

function en999(n: number) {
  const h = Math.floor(n / 100);
  const r = n % 100;
  const out = [];
  if (h) out.push(`${EN_ONES[h]} hundred`);
  if (r)
    out.push(
      r < 20
        ? EN_ONES[r]
        : EN_TENS[Math.floor(r / 10)] + (r % 10 ? `-${EN_ONES[r % 10]}` : ""),
    );
  return out.join(" ");
}

export function englishWords(n: number): string {
  if (!Number.isSafeInteger(n) || n < 0) throw new RangeError("out of range");
  if (n === 0) return "zero";
  const parts: string[] = [];
  let i = 0;
  for (let x = n; x > 0; x = Math.floor(x / 1000), i++) {
    const g = x % 1000;
    if (g)
      parts.unshift(`${en999(g)}${EN_SCALES[i] ? ` ${EN_SCALES[i]}` : ""}`);
  }
  return parts.join(" ");
}

const EN_CUR: Record<
  Exclude<Currency, "none">,
  [string, string, string, string]
> = {
  EGP: ["Egyptian pound", "Egyptian pounds", "piastre", "piastres"],
  SAR: ["Saudi riyal", "Saudi riyals", "halala", "halalas"],
  AED: ["UAE dirham", "UAE dirhams", "fils", "fils"],
  KWD: ["Kuwaiti dinar", "Kuwaiti dinars", "fils", "fils"],
  USD: ["US dollar", "US dollars", "cent", "cents"],
  EUR: ["euro", "euros", "cent", "cents"],
};

export function englishAmount(amount: number, currency: Currency): string {
  if (currency === "none") {
    const [int, dec = ""] = amount.toString().split(".");
    const w = englishWords(Number(int));
    return dec
      ? `${w} point ${[...dec].map((d) => EN_ONES[+d] || "zero").join(" ")}`
      : w;
  }
  const subUnits = subUnitsOf(currency);
  let int = Math.floor(amount);
  let frac = Math.round((amount - int) * subUnits);
  if (frac === subUnits) {
    int += 1;
    frac = 0;
  }
  const [one, many, sOne, sMany] = EN_CUR[currency];
  const parts = [];
  if (int || !frac)
    parts.push(`${englishWords(int)} ${int === 1 ? one : many}`);
  if (frac) parts.push(`${englishWords(frac)} ${frac === 1 ? sOne : sMany}`);
  const s = parts.join(" and ");
  return `${s[0].toUpperCase()}${s.slice(1)} only`;
}
