"use client";

/**
 * Passport and visa photos: crop to a country's print size with the head at
 * the right height, then lay copies out on photo paper for printing.
 * Sizes were checked once against each authority's own page (Nov 2026).
 */
import { canvas, toBlob } from "./image-edit";

export type PhotoSpec = {
  id: string;
  /** print size in mm */
  w: number;
  h: number;
  /** chin-to-crown height in mm */
  head: [number, number];
  /** true when the head range is the authority's own; false = ICAO-style guide */
  headOfficial: boolean;
  /** gap from the top edge to the crown, mm */
  top: number;
  /** digital file size the authority asks for, if it names one */
  px?: [number, number];
  bg: "white" | "light";
};

export const PHOTO_SPECS: PhotoSpec[] = [
  // travel.state.gov: 2×2 in, head 1–1⅜ in, digital 600–1200 px square
  {
    id: "us",
    w: 50.8,
    h: 50.8,
    head: [25, 35],
    headOfficial: true,
    top: 7,
    px: [1200, 1200],
    bg: "white",
  },
  // gov.uk: 45×35 mm, crown to chin 29–34 mm
  {
    id: "gb",
    w: 35,
    h: 45,
    head: [29, 34],
    headOfficial: true,
    top: 5,
    bg: "light",
  },
  // Schengen (e.g. German missions' template): 35×45 mm, 32–36 mm
  {
    id: "schengen",
    w: 35,
    h: 45,
    head: [32, 36],
    headOfficial: true,
    top: 4,
    bg: "light",
  },
  // canada.ca: 50×70 mm, chin to crown 31–36 mm
  {
    id: "ca",
    w: 50,
    h: 70,
    head: [31, 36],
    headOfficial: true,
    top: 12,
    bg: "white",
  },
  // Passport Seva: 4.5×3.5 cm, white background
  {
    id: "in",
    w: 35,
    h: 45,
    head: [32, 36],
    headOfficial: false,
    top: 4,
    bg: "white",
  },
  // Chinese visa centres: 48×33 mm, head 28–33 mm, 3–5 mm above the head
  {
    id: "cn",
    w: 33,
    h: 48,
    head: [28, 33],
    headOfficial: true,
    top: 4,
    bg: "white",
  },
  // ICP: 35×40 mm, white, face 70–80% of the photo
  {
    id: "ae",
    w: 35,
    h: 40,
    head: [28, 32],
    headOfficial: true,
    top: 3.5,
    bg: "white",
  },
  // Saudi and Egyptian passport forms: 4×6 cm, white background
  {
    id: "sa",
    w: 40,
    h: 60,
    head: [36, 42],
    headOfficial: false,
    top: 6,
    bg: "white",
  },
  {
    id: "eg",
    w: 40,
    h: 60,
    head: [36, 42],
    headOfficial: false,
    top: 6,
    bg: "white",
  },
];

export type View = {
  /** 1 = the photo just covers the frame */
  zoom: number;
  /** pan, -1..1 of the spare room each way */
  ox: number;
  oy: number;
  /** degrees */
  rotate: number;
};

/** Renders the framed photo at `k` pixels per mm, on white. */
export function framePhoto(
  bmp: ImageBitmap,
  s: { w: number; h: number },
  v: View,
  k: number,
  size?: [number, number],
) {
  const W = size ? size[0] : s.w * k;
  const H = size ? size[1] : s.h * k;
  const c = canvas(W, H);
  const x = c.getContext("2d")!;
  x.fillStyle = "#fff";
  x.fillRect(0, 0, c.width, c.height);
  const cover = Math.max(c.width / bmp.width, c.height / bmp.height) * v.zoom;
  const dw = bmp.width * cover;
  const dh = bmp.height * cover;
  const sx = (dw - c.width) / 2;
  const sy = (dh - c.height) / 2;
  x.imageSmoothingQuality = "high";
  x.save();
  x.translate(c.width / 2 - v.ox * sx, c.height / 2 - v.oy * sy);
  x.rotate((v.rotate * Math.PI) / 180);
  x.drawImage(bmp, -dw / 2, -dh / 2, dw, dh);
  x.restore();
  return c;
}

/** Crown line, chin band and centre line over a preview. */
export function drawGuides(c: HTMLCanvasElement, s: PhotoSpec) {
  const x = c.getContext("2d")!;
  const k = c.height / s.h;
  const crown = s.top * k;
  const chinMin = (s.top + s.head[0]) * k;
  const chinMax = (s.top + s.head[1]) * k;
  x.save();
  x.fillStyle = "rgba(255, 95, 64, 0.18)";
  x.fillRect(0, chinMin, c.width, chinMax - chinMin);
  x.strokeStyle = "#ff5f40";
  x.lineWidth = Math.max(1.5, c.width / 300);
  x.setLineDash([8, 6]);
  for (const y of [crown, chinMin, chinMax]) {
    x.beginPath();
    x.moveTo(0, y);
    x.lineTo(c.width, y);
    x.stroke();
  }
  x.strokeStyle = "rgba(255, 95, 64, 0.6)";
  x.beginPath();
  x.moveTo(c.width / 2, 0);
  x.lineTo(c.width / 2, c.height);
  x.stroke();
  x.restore();
}

export const PAPERS = {
  "4x6": { w: 101.6, h: 152.4 },
  a4: { w: 210, h: 297 },
} as const;

/** Copies of one photo on photo paper, with thin cut lines. 300 dpi. */
export function photoSheet(
  photo: HTMLCanvasElement,
  s: { w: number; h: number },
  paper: keyof typeof PAPERS,
  max = Infinity,
) {
  const k = 300 / 25.4;
  // pick whichever layout fits the most copies: spaced out, or edge to edge
  const fit = (pw: number, ph: number, margin: number, gap: number) => {
    const cols = Math.floor((pw - 2 * margin + gap + 0.01) / (s.w + gap));
    const rows = Math.floor((ph - 2 * margin + gap + 0.01) / (s.h + gap));
    return { pw, ph, gap, cols, rows, n: cols * rows };
  };
  const { w: pw0, h: ph0 } = PAPERS[paper];
  const best = [
    fit(pw0, ph0, 4, 2),
    fit(ph0, pw0, 4, 2),
    fit(pw0, ph0, 0, 0),
    fit(ph0, pw0, 0, 0),
  ].reduce((a, b) => (b.n > a.n ? b : a));
  const { cols, rows, gap } = best;
  const P = { w: best.pw, h: best.ph };
  const c = canvas(P.w * k, P.h * k);
  const x = c.getContext("2d")!;
  x.fillStyle = "#fff";
  x.fillRect(0, 0, c.width, c.height);
  const gridW = cols * s.w + (cols - 1) * gap;
  const gridH = rows * s.h + (rows - 1) * gap;
  const x0 = (P.w - gridW) / 2;
  const y0 = (P.h - gridH) / 2;
  let n = 0;
  x.strokeStyle = "#bbb";
  x.lineWidth = 1;
  for (let r = 0; r < rows; r++)
    for (let col = 0; col < cols; col++) {
      if (n >= max) break;
      const px = (x0 + col * (s.w + gap)) * k;
      const py = (y0 + r * (s.h + gap)) * k;
      x.drawImage(photo, px, py, s.w * k, s.h * k);
      x.strokeRect(px - 0.5, py - 0.5, s.w * k + 1, s.h * k + 1);
      n++;
    }
  return { canvas: c, count: n };
}

/** Writes the print resolution into a JPEG's JFIF header, so it prints at size. */
export async function jpegAtDpi(c: HTMLCanvasElement, dpi: number, q = 0.95) {
  const blob = await toBlob(c, "image/jpeg", q);
  const b = new Uint8Array(await blob.arrayBuffer());
  // FF D8 FF E0 len(2) "JFIF\0" ver(2) units(1) Xd(2) Yd(2)
  if (b[2] === 0xff && b[3] === 0xe0 && b[6] === 0x4a && b[9] === 0x46) {
    b[13] = 1;
    b[14] = dpi >> 8;
    b[15] = dpi & 255;
    b[16] = dpi >> 8;
    b[17] = dpi & 255;
  }
  return new Blob([b], { type: "image/jpeg" });
}
