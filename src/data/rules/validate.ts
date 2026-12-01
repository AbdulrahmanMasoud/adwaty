/**
 * Checks a rule set edited in the dashboard before it is saved. The same
 * rules as scripts/check-rules.mjs, plus: `data` must keep the shape of the
 * JSON file, because the tools' code reads it field by field.
 * Messages are Arabic: they are shown to the admin.
 */
import type { RuleSet } from ".";

const isDate = (s: unknown) =>
  typeof s === "string" &&
  /^\d{4}-\d{2}-\d{2}$/.test(s) &&
  !isNaN(Date.parse(s));

type Json = unknown;
const kind = (v: Json) =>
  v === null ? "null" : Array.isArray(v) ? "array" : typeof v;

/**
 * Compares `got` against the file's `want`, returning where they differ.
 * Objects need the same keys (a key that is missing in some file array items
 * stays optional); arrays may change length, each item shaped like the
 * file's items.
 */
export function shapeErrors(
  want: Json,
  got: Json,
  path = "data",
  optional?: Set<string>,
): string[] {
  const kw = kind(want);
  const kg = kind(got);
  // null stands for "no limit" next to numbers (top tax band, say)
  const nullable =
    (kw === "null" && kg === "number") || (kw === "number" && kg === "null");
  if (kw !== kg && !nullable) return [`${path}: المتوقع ${kw} ولقينا ${kg}`];
  if (kw === "array") {
    const items = want as Json[];
    if (!items.length) return [];
    const proto = mergeItems(items);
    return (got as Json[]).flatMap((g, i) =>
      shapeErrors(proto.value, g, `${path}[${i}]`, proto.optional),
    );
  }
  if (kw === "object")
    return objectErrors(want, got, path, optional ?? new Set());
  return [];
}

function objectErrors(
  want: Json,
  got: Json,
  path: string,
  optional: Set<string>,
): string[] {
  const w = want as Record<string, Json>;
  const g = got as Record<string, Json>;
  const errs: string[] = [];
  for (const k of Object.keys(w))
    if (!(k in g) && !optional.has(k)) errs.push(`${path}.${k}: ناقص`);
  for (const k of Object.keys(g)) {
    if (!(k in w)) errs.push(`${path}.${k}: مفتاح مش معروف`);
    else errs.push(...shapeErrors(w[k], g[k], `${path}.${k}`));
  }
  return errs;
}

/** One template for array items: every key seen, optional unless in all. */
function mergeItems(items: Json[]): { value: Json; optional?: Set<string> } {
  if (!items.every((i) => kind(i) === "object")) return { value: items[0] };
  const all: Record<string, Json> = {};
  const count = new Map<string, number>();
  for (const it of items as Record<string, Json>[])
    for (const [k, v] of Object.entries(it)) {
      if (!(k in all) || all[k] === null) all[k] = v;
      count.set(k, (count.get(k) ?? 0) + 1);
    }
  const optional = new Set(
    [...count].filter(([, n]) => n < items.length).map(([k]) => k),
  );
  return { value: all, optional };
}

export function validateRule(
  edited: RuleSet,
  file: RuleSet,
  toolIds: Set<string>,
  today = new Date().toISOString().slice(0, 10),
): string[] {
  const e: string[] = [];
  if (edited.id !== file.id) e.push("id لازم يفضل زي ما هو");
  if (JSON.stringify(edited.tools) !== JSON.stringify(file.tools))
    e.push("الأدوات المرتبطة (tools) بتتغير من الكود بس");
  for (const t of edited.tools ?? [])
    if (!toolIds.has(t)) e.push(`أداة مش معروفة: ${t}`);
  if (!edited.title?.ar?.trim() || !edited.title?.en?.trim())
    e.push("العنوان بالعربي والإنجليزي مطلوب");
  if (!isDate(edited.reviewedAt)) e.push("تاريخ المراجعة لازم يكون YYYY-MM-DD");
  else if (edited.reviewedAt > today) e.push("تاريخ المراجعة في المستقبل");
  if (edited.effectiveFrom && !isDate(edited.effectiveFrom))
    e.push("تاريخ السريان لازم يكون YYYY-MM-DD");
  if (
    !Number.isInteger(edited.reviewEveryMonths) ||
    edited.reviewEveryMonths < 1 ||
    edited.reviewEveryMonths > 60
  )
    e.push("المراجعة كل كام شهر: رقم من ١ لـ ٦٠");
  if (!Array.isArray(edited.sources) || !edited.sources.length)
    e.push("لازم مصدر واحد على الأقل");
  for (const s of edited.sources ?? [])
    if (!s?.title?.trim() || !/^https:\/\/\S+$/.test(s?.url ?? ""))
      e.push(`مصدر غلط: ${s?.title || s?.url || "؟"} (لازم عنوان ورابط https)`);
  for (const l of ["ar", "en"] as const) {
    const steps = edited.method?.[l];
    if (
      !Array.isArray(steps) ||
      !steps.length ||
      steps.some((x) => typeof x !== "string" || !x.trim())
    )
      e.push(`خطوات الحساب (${l}) مطلوبة`);
  }
  if (edited.method?.ar?.length !== edited.method?.en?.length)
    e.push("عدد خطوات الحساب بالعربي لازم يساوي الإنجليزي");
  e.push(...shapeErrors(file.data, edited.data));
  return e;
}
