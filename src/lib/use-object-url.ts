"use client";

import { useEffect } from "react";

type Entry = { url: string; refs: number };
const cache = new WeakMap<Blob, Entry>();

function entryFor(blob: Blob): Entry {
  let entry = cache.get(blob);
  if (!entry) {
    entry = { url: URL.createObjectURL(blob), refs: 0 };
    cache.set(blob, entry);
  }
  return entry;
}

/**
 * An object URL for a blob that stays valid while any component uses it.
 * Revoking straight from an effect cleanup breaks under React's dev
 * double-mount (the remount reuses the memoised, already revoked URL), so
 * uses are counted and the URL is revoked a tick after the last one ends.
 */
export function useObjectUrl(blob: Blob | null | undefined): string | null {
  const url = blob ? entryFor(blob).url : null;
  useEffect(() => {
    if (!blob) return;
    const entry = entryFor(blob);
    entry.refs++;
    return () => {
      entry.refs--;
      setTimeout(() => {
        if (entry.refs > 0 || cache.get(blob) !== entry) return;
        cache.delete(blob);
        URL.revokeObjectURL(entry.url);
      }, 0);
    };
  }, [blob]);
  return url;
}
