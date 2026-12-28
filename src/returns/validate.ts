import { asObject, reqArray, reqInt, reqString, unprocessable } from "../http/index.js";

export interface ReturnRequestInput {
  lines: { productId: string; quantity: number }[];
}

export function parseReturnRequest(body: unknown): ReturnRequestInput {
  const obj = asObject(body);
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
  return { lines };
}
