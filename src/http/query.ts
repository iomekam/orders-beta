import { unprocessable } from "./errors.js";

/** Reads an optional non-negative safe integer query parameter; absent gives undefined. */
export function optQueryInt(query: URLSearchParams, key: string): number | undefined {
  const raw = query.get(key);
  if (raw === null) return undefined;
  const n = Number(raw);
  if (!/^[0-9]+$/.test(raw) || !Number.isSafeInteger(n)) {
    throw unprocessable(
      "validation_failed",
      `${key} must be a non-negative integer no greater than ${Number.MAX_SAFE_INTEGER}`,
    );
  }
  return n;
}
