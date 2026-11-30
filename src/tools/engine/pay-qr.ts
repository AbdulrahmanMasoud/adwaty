/**
 * Payment QR payloads that any banking app can read: Brazil's Pix (EMV "BR
 * Code", static) and India's UPI deep link.
 */

/* ---------------- EMV TLV helpers ---------------- */

const tlv = (id: string, value: string) =>
  `${id}${String(value.length).padStart(2, "0")}${value}`;

/** CRC16-CCITT (poly 0x1021, start 0xFFFF), as the BR Code spec requires. */
export function crc16(s: string) {
  let crc = 0xffff;
  for (const byte of new TextEncoder().encode(s)) {
    crc ^= byte << 8;
    for (let i = 0; i < 8; i++)
      crc = crc & 0x8000 ? ((crc << 1) ^ 0x1021) & 0xffff : (crc << 1) & 0xffff;
  }
  return crc.toString(16).toUpperCase().padStart(4, "0");
}

/** Names and cities in a BR Code are plain ASCII: accents dropped, length capped. */
const ascii = (s: string, max: number) =>
  s
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[^\x20-\x7e]/g, "")
    .trim()
    .slice(0, max);

export type PixKeyKind = "cpf" | "cnpj" | "phone" | "email" | "random";

/** The key as Pix stores it: digits for CPF/CNPJ, +55… for phones, lowercase email. */
export function normalizePixKey(key: string, kind: PixKeyKind) {
  const k = key.trim();
  switch (kind) {
    case "cpf":
    case "cnpj":
      return k.replace(/[^0-9A-Za-z]/g, "").toUpperCase();
    case "phone": {
      const d = k.replace(/\D/g, "");
      return d.startsWith("55") && d.length >= 12 ? `+${d}` : `+55${d}`;
    }
    case "email":
      return k.toLowerCase();
    default:
      return k.toLowerCase();
  }
}

export function pixPayload(o: {
  key: string;
  name: string;
  city: string;
  amount?: number;
  txid?: string;
  message?: string;
}) {
  const account =
    tlv("00", "br.gov.bcb.pix") +
    tlv("01", o.key) +
    (o.message ? tlv("02", ascii(o.message, 72)) : "");
  const txid =
    (o.txid || "***").replace(/[^A-Za-z0-9*]/g, "").slice(0, 25) || "***";
  const body =
    tlv("00", "01") +
    tlv("26", account) +
    tlv("52", "0000") +
    tlv("53", "986") +
    (o.amount && o.amount > 0 ? tlv("54", o.amount.toFixed(2)) : "") +
    tlv("58", "BR") +
    tlv("59", ascii(o.name, 25) || "N") +
    tlv("60", ascii(o.city, 15) || "BRASIL") +
    tlv("62", tlv("05", txid)) +
    "6304";
  return body + crc16(body);
}

type Fields = Record<string, string>;

function readTlv(s: string): Fields | null {
  const out: Fields = {};
  let i = 0;
  while (i < s.length) {
    const id = s.slice(i, i + 2);
    const len = Number(s.slice(i + 2, i + 4));
    if (!/^\d{2}$/.test(id) || !Number.isInteger(len) || i + 4 + len > s.length)
      return null;
    out[id] = s.slice(i + 4, i + 4 + len);
    i += 4 + len;
  }
  return out;
}

/** Reads a "Pix copia e cola" code and checks its CRC. */
export function readPix(code: string) {
  const s = code.trim();
  const top = readTlv(s);
  if (!top || !top["26"] || !top["63"]) return null;
  const acc = readTlv(top["26"]) ?? {};
  const extra = readTlv(top["62"] ?? "") ?? {};
  return {
    crcOk: crc16(s.slice(0, -4)) === top["63"].toUpperCase(),
    gui: acc["00"] ?? "",
    key: acc["01"] ?? "",
    url: acc["25"] ?? "", // dynamic codes point to a URL instead of a key
    message: acc["02"] ?? "",
    amount: top["54"] ? Number(top["54"]) : null,
    name: top["59"] ?? "",
    city: top["60"] ?? "",
    txid: extra["05"] ?? "",
  };
}

/* ---------------- UPI ---------------- */

export const isVpa = (s: string) =>
  /^[a-zA-Z0-9.\-_]{2,256}@[a-zA-Z][a-zA-Z0-9]{1,63}$/.test(s.trim());

export function upiLink(o: {
  vpa: string;
  name: string;
  amount?: number;
  note?: string;
}) {
  // the address keeps its "@" (it only holds safe characters); the rest is
  // percent-encoded with %20 for spaces, as UPI apps expect
  const parts = [`pa=${o.vpa.trim()}`];
  const add = (k: string, v: string) =>
    parts.push(`${k}=${encodeURIComponent(v)}`);
  if (o.name.trim()) add("pn", o.name.trim());
  if (o.amount && o.amount > 0) add("am", o.amount.toFixed(2));
  add("cu", "INR");
  if (o.note?.trim()) add("tn", o.note.trim().slice(0, 80));
  return `upi://pay?${parts.join("&")}`;
}
