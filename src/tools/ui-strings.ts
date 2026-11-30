import type { Dictionary } from "@/i18n/server";

type ToolUi = Dictionary["toolUi"];

/** Sections whose name doesn't follow the camelCase(id) convention. */
const LEGACY: Record<string, (keyof ToolUi)[]> = {
  "compress-image": ["compress"],
  "resize-image": ["resize"],
  "crop-image": ["crop"],
  "convert-image": ["convert"],
  "split-pdf": ["split"],
  "word-count": ["words"],
};

/** Shared sections a few tools use besides their own. */
const SHARED: Record<string, (keyof ToolUi)[]> = {
  "cpf-cnpj": ["idCheck"],
  "curp-validator": ["idCheck"],
  "dni-nie": ["idCheck"],
  "pix-qr": ["payQr"],
  "upi-qr": ["payQr"],
  "uae-gratuity": ["labor"],
  "ksa-end-of-service": ["labor"],
  "uk-salary": ["salaryShared"],
  "india-salary": ["salaryShared"],
  "spain-salary": ["salaryShared"],
  "word-to-pdf": ["officeToPdf"],
  "excel-to-pdf": ["officeToPdf"],
  "ppt-to-pdf": ["officeToPdf"],
  "compress-video": ["video"],
  "trim-video": ["video"],
  "video-to-gif": ["video"],
  "convert-video": ["video"],
  "mute-video": ["video"],
  "video-to-mp3": ["video"],
};

const camel = (id: string) =>
  id.replace(/-([a-z0-9])/g, (_, c: string) => c.toUpperCase());

/**
 * Only the strings one tool needs, so a tool page doesn't ship every tool's UI text.
 * Convention: a tool's section in `toolUi` is camelCase(id), e.g. date-diff → dateDiff.
 */
export function uiFor(all: ToolUi, id: string, category: string): ToolUi {
  // plus the category's shared section when there is one (e.g. `calc`)
  const keys = [
    ...(LEGACY[id] ?? [camel(id) as keyof ToolUi]),
    category as keyof ToolUi,
    ...(SHARED[id] ?? []),
  ];
  const picked: Partial<Record<keyof ToolUi, unknown>> = {
    common: all.common,
    errors: all.errors,
  };
  for (const k of keys) if (k in all) picked[k] = all[k];
  return picked as ToolUi;
}
