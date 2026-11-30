import { ToolError, type ToolErrorCode } from "./errors";

/** Server error codes → messages the tools already know how to show. */
const SERVER_ERRORS: Record<string, ToolErrorCode> = {
  rate_limited: "rateLimited",
  busy: "serverBusy",
  timeout: "serverTimeout",
  too_big: "fileTooBig",
  too_many_pixels: "tooLarge",
  unreadable: "unreadable",
};

/**
 * POST a form to one of our /api/tools/* routes (which forward to the
 * worker). Returns the response when it is OK; otherwise throws a ToolError
 * with a translated message.
 */
export async function postTool(path: string, form: FormData) {
  let res: Response;
  try {
    res = await fetch(path, { method: "POST", body: form });
  } catch {
    throw new ToolError("serverDown");
  }
  if (res.ok) return res;
  const json = (await res.json().catch(() => ({}))) as { error?: string };
  throw new ToolError(SERVER_ERRORS[json.error ?? ""] ?? "serverDown");
}
