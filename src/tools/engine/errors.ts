/** Error codes map to translated messages in dictionaries → toolUi.errors */
export type ToolErrorCode =
  | "unsupportedImage"
  | "encrypted"
  | "rangeSyntax"
  | "rangeBounds"
  | "rangeEmpty"
  | "tooLarge"
  | "needSize"
  | "needText"
  | "qrTooLong"
  | "invalidBase64"
  | "deleteAll"
  | "needImage"
  | "needSignature"
  | "cropTooBig"
  | "cantReach"
  | "badSvg"
  | "unsupportedAudio"
  | "tooShort"
  | "noText"
  | "noImages"
  | "needBoxes"
  | "underMin"
  | "badRange"
  | "noFields"
  | "emptyText"
  | "needTwo"
  | "rateLimited"
  | "serverBusy"
  | "serverTimeout"
  | "serverDown"
  | "unreadable"
  | "fileTooBig"
  | "noWebCodecs"
  | "unsupportedVideo"
  | "sizeTooSmall"
  | "noAudioTrack"
  | "unknown";

export class ToolError extends Error {
  constructor(
    public code: ToolErrorCode,
    public vars: Record<string, string | number> = {},
  ) {
    super(code);
    this.name = "ToolError";
  }
}

export function toToolError(e: unknown): ToolError {
  if (e instanceof ToolError) return e;
  // Errors crossing the worker boundary arrive as plain objects
  if (
    e &&
    typeof e === "object" &&
    "code" in e &&
    typeof (e as { code: unknown }).code === "string"
  ) {
    const { code, vars } = e as {
      code: ToolErrorCode;
      vars?: Record<string, string | number>;
    };
    return new ToolError(code, vars ?? {});
  }
  return new ToolError("unknown");
}
