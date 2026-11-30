/**
 * Office → PDF limits shared by the browser and the API route. The worker
 * accepts the same extensions (worker/office.go) and hands the file to
 * LibreOffice through Gotenberg.
 */
export const OFFICE_EXTS = {
  word: ["docx", "doc", "odt", "rtf"],
  excel: ["xlsx", "xls", "ods"],
  ppt: ["pptx", "ppt", "odp"],
} as const;
export type OfficeKind = keyof typeof OFFICE_EXTS;

export const ALL_OFFICE_EXTS: readonly string[] =
  Object.values(OFFICE_EXTS).flat();

export const OFFICE_MAX_BYTES = 25 * 1024 * 1024;

/** lower-case extension without the dot, or "" */
export const extOf = (name: string) =>
  /\.([a-z0-9]+)$/i.exec(name)?.[1]?.toLowerCase() ?? "";
