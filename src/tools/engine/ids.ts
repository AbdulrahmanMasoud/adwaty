/**
 * Check digits of national ID and tax numbers. Only the published structure is
 * checked; whether a number was really issued is up to the issuing authority.
 */

const onlyDigits = (s: string) => s.replace(/\D/g, "");

const randDigits = (n: number) => {
  const a = new Uint8Array(n);
  crypto.getRandomValues(a);
  return [...a].map((x) => x % 10).join("");
};

/* ---------------- Brazil: CPF ---------------- */

function cpfDigit(body: string, start: number) {
  let sum = 0;
  for (let i = 0; i < body.length; i++) sum += +body[i] * (start - i);
  const r = sum % 11;
  return r < 2 ? 0 : 11 - r;
}

export function checkCpf(input: string) {
  const d = onlyDigits(input);
  if (d.length !== 11) return { ok: false as const, reason: "length" as const };
  if (/^(\d)\1{10}$/.test(d))
    return { ok: false as const, reason: "repeated" as const };
  const d1 = cpfDigit(d.slice(0, 9), 10);
  const d2 = cpfDigit(d.slice(0, 9) + d1, 11);
  const ok = d.endsWith(`${d1}${d2}`);
  return ok
    ? { ok: true as const, formatted: formatCpf(d), region: CPF_REGION[+d[8]] }
    : { ok: false as const, reason: "digits" as const, expected: `${d1}${d2}` };
}

export const formatCpf = (d: string) =>
  `${d.slice(0, 3)}.${d.slice(3, 6)}.${d.slice(6, 9)}-${d.slice(9)}`;

/** Ninth digit = the fiscal region that issued the CPF. */
const CPF_REGION = [
  "RS",
  "DF, GO, MS, MT, TO",
  "AC, AM, AP, PA, RO, RR",
  "CE, MA, PI",
  "AL, PB, PE, RN",
  "BA, SE",
  "MG",
  "ES, RJ",
  "SP",
  "PR, SC",
];

export function makeCpf() {
  let body = randDigits(9);
  while (/^(\d)\1{8}$/.test(body)) body = randDigits(9);
  const d1 = cpfDigit(body, 10);
  return formatCpf(body + d1 + cpfDigit(body + d1, 11));
}

/* ---------------- Brazil: CNPJ (numeric and, since July 2026, alphanumeric) ---------------- */

const W1 = [5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2];
const W2 = [6, 5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2];

/** Each character counts as its ASCII code minus 48: 0–9 stay, A = 17 … Z = 42. */
function cnpjDigit(body: string, w: number[]) {
  let sum = 0;
  for (let i = 0; i < body.length; i++) sum += (body.charCodeAt(i) - 48) * w[i];
  const r = sum % 11;
  return r < 2 ? 0 : 11 - r;
}

export const cleanCnpj = (s: string) =>
  s.toUpperCase().replace(/[^0-9A-Z]/g, "");

export function checkCnpj(input: string) {
  const c = cleanCnpj(input);
  if (c.length !== 14) return { ok: false as const, reason: "length" as const };
  if (!/^[0-9A-Z]{12}\d{2}$/.test(c))
    return { ok: false as const, reason: "format" as const };
  if (/^(\d)\1{13}$/.test(c))
    return { ok: false as const, reason: "repeated" as const };
  const d1 = cnpjDigit(c.slice(0, 12), W1);
  const d2 = cnpjDigit(c.slice(0, 12) + d1, W2);
  const ok = c.endsWith(`${d1}${d2}`);
  return ok
    ? {
        ok: true as const,
        formatted: formatCnpj(c),
        branch: c.slice(8, 12),
        alpha: /[A-Z]/.test(c),
      }
    : { ok: false as const, reason: "digits" as const, expected: `${d1}${d2}` };
}

export const formatCnpj = (c: string) =>
  `${c.slice(0, 2)}.${c.slice(2, 5)}.${c.slice(5, 8)}/${c.slice(8, 12)}-${c.slice(12)}`;

export function makeCnpj(alpha: boolean) {
  const pool = alpha ? "0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ" : "0123456789";
  const a = new Uint8Array(8);
  crypto.getRandomValues(a);
  const root = [...a].map((x) => pool[x % pool.length]).join("");
  const body = root + "0001";
  const d1 = cnpjDigit(body, W1);
  return formatCnpj(body + d1 + cnpjDigit(body + d1, W2));
}

/* ---------------- Mexico: CURP ---------------- */

export const CURP_STATES: Record<string, string> = {
  AS: "Aguascalientes",
  BC: "Baja California",
  BS: "Baja California Sur",
  CC: "Campeche",
  CL: "Coahuila",
  CM: "Colima",
  CS: "Chiapas",
  CH: "Chihuahua",
  DF: "Ciudad de México",
  DG: "Durango",
  GT: "Guanajuato",
  GR: "Guerrero",
  HG: "Hidalgo",
  JC: "Jalisco",
  MC: "Estado de México",
  MN: "Michoacán",
  MS: "Morelos",
  NT: "Nayarit",
  NL: "Nuevo León",
  OC: "Oaxaca",
  PL: "Puebla",
  QT: "Querétaro",
  QR: "Quintana Roo",
  SP: "San Luis Potosí",
  SL: "Sinaloa",
  SR: "Sonora",
  TC: "Tabasco",
  TS: "Tamaulipas",
  TL: "Tlaxcala",
  VZ: "Veracruz",
  YN: "Yucatán",
  ZS: "Zacatecas",
  NE: "Nacido en el extranjero",
};

const CURP_RE =
  /^([A-Z][AEIOUX][A-Z]{2})(\d{2})(\d{2})(\d{2})([HMX])([A-Z]{2})([B-DF-HJ-NP-TV-Z]{3})([0-9A-Z])(\d)$/;
const CURP_CHARS = "0123456789ABCDEFGHIJKLMNÑOPQRSTUVWXYZ";

export function checkCurp(input: string) {
  const c = input.toUpperCase().replace(/\s/g, "");
  if (c.length !== 18) return { ok: false as const, reason: "length" as const };
  const m = CURP_RE.exec(c);
  if (!m) return { ok: false as const, reason: "format" as const };
  const [, , yy, mm, dd, sex, state, , diff] = m;
  if (!CURP_STATES[state])
    return { ok: false as const, reason: "state" as const };
  // 17th character: a digit for births before 2000, a letter from 2000 on
  const year = (/\d/.test(diff) ? 1900 : 2000) + +yy;
  const date = new Date(Date.UTC(year, +mm - 1, +dd));
  if (date.getUTCMonth() !== +mm - 1 || date.getUTCDate() !== +dd)
    return { ok: false as const, reason: "date" as const };
  let sum = 0;
  for (let i = 0; i < 17; i++) sum += CURP_CHARS.indexOf(c[i]) * (18 - i);
  const check = (10 - (sum % 10)) % 10;
  if (check !== +c[17])
    return {
      ok: false as const,
      reason: "digits" as const,
      expected: String(check),
    };
  return {
    ok: true as const,
    birth: Date.UTC(year, +mm - 1, +dd),
    sex: sex as "H" | "M" | "X",
    state: CURP_STATES[state],
  };
}

/* ---------------- Spain: DNI and NIE ---------------- */

const DNI_LETTERS = "TRWAGMYFPDXBNJZSQVHLCKE";

export function checkDni(input: string) {
  const c = input.toUpperCase().replace(/[\s.-]/g, "");
  const m = /^([XYZ]?)(\d{7,8})([A-Z])$/.exec(c);
  if (!m) return { ok: false as const, reason: "format" as const };
  const [, prefix, num, letter] = m;
  if (prefix && num.length !== 7)
    return { ok: false as const, reason: "format" as const };
  if (!prefix && num.length !== 8)
    return { ok: false as const, reason: "format" as const };
  const n = +(prefix ? "XYZ".indexOf(prefix) + num : num);
  const expected = DNI_LETTERS[n % 23];
  return letter === expected
    ? {
        ok: true as const,
        kind: prefix ? ("nie" as const) : ("dni" as const),
        formatted: `${prefix}${num}${letter}`,
      }
    : { ok: false as const, reason: "digits" as const, expected };
}

/** The letter for a number typed without it. */
export function dniLetter(input: string) {
  const c = input.toUpperCase().replace(/[\s.-]/g, "");
  const m = /^([XYZ]?)(\d{7,8})$/.exec(c);
  if (!m) return null;
  return DNI_LETTERS[+(m[1] ? "XYZ".indexOf(m[1]) + m[2] : m[2]) % 23];
}

export function makeDni(nie: boolean) {
  if (nie) {
    const p = "XYZ"[randDigits(1).charCodeAt(0) % 3];
    const num = randDigits(7);
    return `${p}${num}${DNI_LETTERS[+("XYZ".indexOf(p) + num) % 23]}`;
  }
  const num = randDigits(8);
  return `${num}${DNI_LETTERS[+num % 23]}`;
}
