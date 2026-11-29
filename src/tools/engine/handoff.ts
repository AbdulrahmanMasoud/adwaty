"use client";

/**
 * Hands files picked on the home page to the tool page the user chose.
 * Client-side navigation keeps this module in memory, so nothing is uploaded.
 */
let pending: File[] | null = null;

export function handOff(files: File[]) {
  pending = files;
}

export function takeHandOff(accept: (f: File) => boolean): File[] {
  const files = pending?.filter(accept) ?? [];
  pending = null;
  return files;
}
