/** Tools suggested on the home page for each kind of dropped file. */
export type FileKind = "pdf" | "image" | "video" | "audio" | "doc";

export const SUGGEST: Record<FileKind, string[]> = {
  pdf: ["merge-pdf", "split-pdf", "compress-pdf", "pdf-to-word", "sign-pdf"],
  image: [
    "compress-image",
    "resize-image",
    "convert-image",
    "images-to-pdf",
    "crop-image",
    "remove-bg",
  ],
  video: ["video-to-mp3", "compress-video", "trim-video", "video-to-gif"],
  audio: ["trim-audio", "compress-audio", "speech-to-text", "merge-audio"],
  doc: ["word-to-pdf", "excel-to-pdf", "ppt-to-pdf"],
};

export const SUGGESTED_IDS = [...new Set(Object.values(SUGGEST).flat())];
