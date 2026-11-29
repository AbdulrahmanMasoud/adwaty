/// <reference lib="webworker" />
// Runs a user's regular expression off the main thread, so a catastrophic
// pattern can be killed (the page terminates this worker after a timeout).

export type RegexJob = {
  pattern: string;
  flags: string;
  text: string;
  replace: string | null;
};
export type RegexMatch = {
  index: number;
  text: string;
  groups: (string | undefined)[];
  named?: Record<string, string>;
};
export type RegexResult =
  | {
      ok: true;
      matches: RegexMatch[];
      truncated: boolean;
      replaced: string | null;
    }
  | { ok: false; error: string };

const LIMIT = 1000;

self.onmessage = (e: MessageEvent<RegexJob>) => {
  const { pattern, flags, text, replace } = e.data;
  let result: RegexResult;
  try {
    const re = new RegExp(pattern, flags.includes("g") ? flags : `${flags}g`);
    const matches: RegexMatch[] = [];
    let truncated = false;
    for (const m of text.matchAll(re)) {
      if (matches.length >= LIMIT) {
        truncated = true;
        break;
      }
      matches.push({
        index: m.index ?? 0,
        text: m[0],
        groups: m.slice(1),
        named: m.groups,
      });
      if (!flags.includes("g")) break;
    }
    const replaced =
      replace === null
        ? null
        : text.replace(new RegExp(pattern, flags), replace);
    result = { ok: true, matches, truncated, replaced };
  } catch (err) {
    result = { ok: false, error: (err as Error).message };
  }
  (self as unknown as DedicatedWorkerGlobalScope).postMessage(result);
};
