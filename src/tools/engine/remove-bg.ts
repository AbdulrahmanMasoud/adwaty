/**
 * Background removal limits shared by the browser and the API route. The
 * model (IS-Net, worker/bg.go) works at 1024 px, so the browser sends a copy
 * at most that size and applies the returned mask to the original.
 */
export const BG_SIDE = 1024;
export const BG_MAX_BYTES = 4 * 1024 * 1024;

/** Scale that fits the longest side into BG_SIDE (never enlarges). */
export const bgScale = (w: number, h: number) =>
  Math.min(1, BG_SIDE / Math.max(w, h));
