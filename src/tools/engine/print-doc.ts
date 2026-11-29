"use client";

/**
 * Documents made as HTML and saved through the browser's own print-to-PDF:
 * real, selectable text with correct Arabic shaping, at any length.
 */

export type PrintOpts = {
  paper: "A4" | "A5" | "letter";
  marginMm: number;
  fontPt: number;
  font: "sans" | "serif" | "mono";
  title: string;
};

const FONTS = {
  sans: `system-ui, -apple-system, "Segoe UI", Tahoma, "Noto Sans Arabic", "Noto Sans", sans-serif`,
  serif: `"Amiri", "Noto Naskh Arabic", "Times New Roman", Georgia, serif`,
  mono: `ui-monospace, "Cascadia Mono", Menlo, Consolas, monospace`,
};

const esc = (s: string) =>
  s.replace(
    /[&<>"]/g,
    (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!,
  );

/** Plain text → paragraphs, each with its own direction. */
export function textToHtml(text: string) {
  return text
    .split(/\n{2,}/)
    .map((p) => `<p dir="auto">${esc(p).replace(/\n/g, "<br>")}</p>`)
    .join("\n");
}

/** Strips anything active from HTML made out of user text. */
export function sanitize(html: string) {
  const doc = new DOMParser().parseFromString(
    `<body>${html}</body>`,
    "text/html",
  );
  doc
    .querySelectorAll(
      "script,style,iframe,object,embed,link,meta,base,form,input,button,textarea,select",
    )
    .forEach((n) => n.remove());
  for (const el of doc.body.querySelectorAll("*")) {
    for (const a of [...el.attributes]) {
      const v = a.value.trim().toLowerCase();
      if (
        a.name.startsWith("on") ||
        ((a.name === "href" || a.name === "src") &&
          /^(javascript|vbscript|data:text)/.test(v))
      )
        el.removeAttribute(a.name);
    }
  }
  // each block finds its own direction, so mixed Arabic/English documents read right
  doc.body
    .querySelectorAll("p,li,ul,ol,table,h1,h2,h3,h4,h5,h6,blockquote,td,th")
    .forEach((n) => n.setAttribute("dir", "auto"));
  return doc.body.innerHTML;
}

export function pageHtml(body: string, o: PrintOpts) {
  const size = o.paper === "letter" ? "letter" : o.paper;
  return `<!doctype html><html><head><meta charset="utf-8"><title>${esc(o.title)}</title>
<style>
@page { size: ${size}; margin: ${o.marginMm}mm; }
html { background: #fff; }
body { margin: 0; padding: 16px; color: #111; font: ${o.fontPt}pt/1.7 ${FONTS[o.font]}; overflow-wrap: anywhere; }
@media print { body { padding: 0; } }
h1,h2,h3,h4 { line-height: 1.3; margin: 1.2em 0 .5em; break-after: avoid; }
h1 { font-size: 1.9em; } h2 { font-size: 1.5em; } h3 { font-size: 1.25em; }
p, ul, ol, pre, table, blockquote { margin: 0 0 .8em; }
img { max-width: 100%; }
pre { background: #f5f5f4; padding: .8em; border-radius: 6px; white-space: pre-wrap; direction: ltr; text-align: left; font: .85em/1.5 ${FONTS.mono}; }
code { font-family: ${FONTS.mono}; font-size: .9em; background: #f5f5f4; padding: 0 .25em; border-radius: 3px; }
pre code { background: none; padding: 0; }
blockquote { border-inline-start: 4px solid #d6d3d1; padding-inline-start: 1em; color: #57534e; }
table { border-collapse: collapse; width: 100%; }
th, td { border: 1px solid #d6d3d1; padding: .35em .6em; text-align: start; }
th { background: #f5f5f4; }
tr, img, pre { break-inside: avoid; }
hr { border: 0; border-top: 1px solid #d6d3d1; margin: 1.5em 0; }
a { color: #1d4ed8; }
</style></head><body>${body}</body></html>`;
}

/** Opens the print dialog for a sandboxed frame; resolves once it's shown. */
export function printFrame(frame: HTMLIFrameElement) {
  const w = frame.contentWindow;
  if (!w) return false;
  w.focus();
  w.print();
  return true;
}
