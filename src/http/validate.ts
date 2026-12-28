import { unprocessable } from "./errors.js";

export type Obj = Record<string, unknown>;

const invalid = (message: string) => unprocessable("validation_failed", message);

export function asObject(value: unknown, what = "body"): Obj {
  if (typeof value !== "object" || value === null || Array.isArray(value)) {
    throw invalid(`${what} must be a JSON object`);
  }
  return value as Obj;
}

export function reqString(obj: Obj, key: string, max = 200): string {
  const value = obj[key];
  if (typeof value !== "string" || value.trim() === "") {
    throw invalid(`${key} must be a non-empty string`);
  }
  if (value.length > max) throw invalid(`${key} must be at most ${max} characters`);
  return value.trim();
}

export function optString(obj: Obj, key: string, max = 200): string | undefined {
  return obj[key] === undefined ? undefined : reqString(obj, key, max);
}

export function reqInt(obj: Obj, key: string, min: number, max = Number.MAX_SAFE_INTEGER): number {
  const value = obj[key];
  if (typeof value !== "number" || !Number.isInteger(value) || value < min || value > max) {
    throw invalid(`${key} must be an integer between ${min} and ${max}`);
  }
  return value;
}

export function optInt(obj: Obj, key: string, min: number, max?: number): number | undefined {
  return obj[key] === undefined ? undefined : reqInt(obj, key, min, max);
}

export function optBool(obj: Obj, key: string): boolean | undefined {
  const value = obj[key];
  if (value === undefined) return undefined;
  if (typeof value !== "boolean") throw invalid(`${key} must be a boolean`);
  return value;
}

export function reqArray(obj: Obj, key: string, min: number, max: number): unknown[] {
  const value = obj[key];
  if (!Array.isArray(value) || value.length < min || value.length > max) {
    throw invalid(`${key} must be an array of ${min} to ${max} items`);
  }
  return value;
}

export function optArray(obj: Obj, key: string, max: number): unknown[] {
  return obj[key] === undefined ? [] : reqArray(obj, key, 0, max);
}
