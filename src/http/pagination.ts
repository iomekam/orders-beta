import { unprocessable } from "./errors.js";

export const DEFAULT_LIMIT = 50;
export const MAX_LIMIT = 200;

export function parseLimit(query: URLSearchParams): number {
  const raw = query.get("limit");
  if (raw === null) return DEFAULT_LIMIT;
  const n = Number(raw);
  if (!Number.isInteger(n) || n < 1 || n > MAX_LIMIT) {
    throw unprocessable("validation_failed", `limit must be an integer between 1 and ${MAX_LIMIT}`);
  }
  return n;
}

export function parseOffset(query: URLSearchParams): number {
  const raw = query.get("offset");
  if (raw === null) return 0;
  const n = Number(raw);
  if (!Number.isInteger(n) || n < 0) {
    throw unprocessable("validation_failed", "offset must be a non-negative integer");
  }
  return n;
}

export function encodeCursor(position: number): string {
  return Buffer.from(JSON.stringify({ after: position })).toString("base64url");
}

export function decodeCursor(cursor: string | null): number {
  if (cursor === null || cursor === "") return 0;
  try {
    const parsed = JSON.parse(Buffer.from(cursor, "base64url").toString("utf8")) as { after?: unknown };
    if (typeof parsed.after === "number" && Number.isInteger(parsed.after) && parsed.after >= 0) {
      return parsed.after;
    }
  } catch {
    // fall through to the error below
  }
  throw unprocessable("validation_failed", "cursor is not valid");
}
