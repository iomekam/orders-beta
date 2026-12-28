import {
  asObject,
  optArray,
  reqArray,
  reqInt,
  reqString,
  unprocessable,
} from "../http/index.js";
import type { OrderStatus } from "../storage/index.js";

export interface CreateOrderInput {
  region: string;
  discountCodes: string[];
  lines: { productId: string; quantity: number }[];
}

export function parseCreateOrder(body: unknown): CreateOrderInput {
  const obj = asObject(body);
  const region = reqString(obj, "region", 16).toUpperCase();
  const lines = reqArray(obj, "lines", 1, 50).map((raw, i) => {
    const line = asObject(raw, `lines[${i}]`);
    return {
      productId: reqString(line, "productId", 64),
      quantity: reqInt(line, "quantity", 1, 1000),
    };
  });
  const ids = new Set(lines.map((l) => l.productId));
  if (ids.size !== lines.length) {
    throw unprocessable("validation_failed", "each product may appear on one line only");
  }
  const discountCodes = optArray(obj, "discountCodes", 10).map((code) => {
    if (typeof code !== "string") throw unprocessable("validation_failed", "discountCodes must be strings");
    return code;
  });
  return { region, discountCodes, lines };
}

const STATUSES: readonly OrderStatus[] = ["pending", "paid", "cancelled"];

export function parseStatusFilter(query: URLSearchParams): OrderStatus | undefined {
  const raw = query.get("status");
  if (raw === null) return undefined;
  const status = STATUSES.find((s) => s === raw);
  if (!status) throw unprocessable("validation_failed", `status must be one of ${STATUSES.join(", ")}`);
  return status;
}
