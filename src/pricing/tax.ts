import { unprocessable } from "../http/index.js";

/** Tax rate per region, in basis points (1/100 of a percent). */
const TAX_RATES_BPS: Record<string, number> = {
  US: 700,
  EU: 2000,
};

export function taxRateBps(region: string): number {
  const rate = TAX_RATES_BPS[region];
  if (rate === undefined) throw unprocessable("unknown_region", `unsupported region ${region}`);
  return rate;
}
