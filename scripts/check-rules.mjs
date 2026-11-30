// Checks every rule file in src/data/rules and lists what's due for review.
// Schema errors fail (exit 1); overdue reviews are reported but don't fail.
import { readFileSync, readdirSync } from "node:fs";

const DIR = new URL("../src/data/rules/", import.meta.url);
const registry = readFileSync(
  new URL("../src/tools/registry.ts", import.meta.url),
  "utf8",
);
const toolIds = new Set(
  [...registry.matchAll(/id: "([^"]+)"/g)].map((m) => m[1]),
);
const index = readFileSync(new URL("index.ts", DIR), "utf8");

const today = new Date().toISOString().slice(0, 10);
const isDate = (s) => /^\d{4}-\d{2}-\d{2}$/.test(s) && !isNaN(Date.parse(s));
const errors = [];
const rows = [];

for (const file of readdirSync(DIR).filter((f) => f.endsWith(".json"))) {
  const r = JSON.parse(readFileSync(new URL(file, DIR), "utf8"));
  const bad = (msg) => errors.push(`${file}: ${msg}`);
  if (r.id !== file.replace(/\.json$/, "")) bad("id must match the file name");
  if (!index.includes(`./${file}"`)) bad("not registered in index.ts");
  if (!r.title?.ar || !r.title?.en) bad("title.ar and title.en are required");
  if (!isDate(r.reviewedAt)) bad("reviewedAt must be YYYY-MM-DD");
  if (r.reviewedAt > today) bad("reviewedAt is in the future");
  if (r.effectiveFrom && !isDate(r.effectiveFrom)) bad("bad effectiveFrom");
  if (!(r.reviewEveryMonths > 0)) bad("reviewEveryMonths must be > 0");
  if (!Array.isArray(r.tools) || !r.tools.length) bad("tools is empty");
  for (const t of r.tools ?? [])
    if (!toolIds.has(t)) bad(`unknown tool "${t}"`);
  if (!Array.isArray(r.sources) || !r.sources.length) bad("needs a source");
  for (const s of r.sources ?? [])
    if (!s.title || !/^https:\/\//.test(s.url ?? ""))
      bad(`bad source ${JSON.stringify(s)}`);
  if (r.data === undefined) bad("data is missing");
  for (const l of ["ar", "en"])
    if (
      !Array.isArray(r.method?.[l]) ||
      !r.method[l].length ||
      r.method[l].some((x) => typeof x !== "string" || !x.trim())
    )
      bad(`method.${l} must list the calculation steps`);
  if (r.method?.ar?.length !== r.method?.en?.length)
    bad("method.ar and method.en must have the same number of steps");

  const [y, m, d] = r.reviewedAt.split("-").map(Number);
  const due = new Date(Date.UTC(y, m - 1 + r.reviewEveryMonths, d))
    .toISOString()
    .slice(0, 10);
  rows.push({ id: r.id, reviewed: r.reviewedAt, due, overdue: due <= today });
}

rows.sort((a, b) => a.due.localeCompare(b.due));
for (const r of rows)
  console.log(
    `${r.overdue ? "⚠ due " : "  ok  "} ${r.due}  ${r.id} (reviewed ${r.reviewed})`,
  );
if (errors.length) {
  console.error(`\n${errors.length} problem(s):\n- ${errors.join("\n- ")}`);
  process.exit(1);
}
