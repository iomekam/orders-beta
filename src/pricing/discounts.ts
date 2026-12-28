import { unprocessable } from "../http/index.js";
import type { DiscountApplication } from "../storage/index.js";

interface DiscountDefinition {
  kind: "percent" | "fixed";
  value: number;
}

const DISCOUNT_CODES: Record<string, DiscountDefinition> = {
  SAVE10: { kind: "percent", value: 10 },
  SAVE25: { kind: "percent", value: 25 },
  WELCOME5: { kind: "fixed", value: 500 },
  FLAT20: { kind: "fixed", value: 2000 },
};

export function resolveDiscounts(codes: string[]): DiscountApplication[] {
  return codes.map((raw) => {
    const code = raw.trim().toUpperCase();
    const definition = DISCOUNT_CODES[code];
    if (!definition) throw unprocessable("unknown_discount_code", `unknown discount code ${raw}`);
    return { code, kind: definition.kind, value: definition.value };
  });
}
