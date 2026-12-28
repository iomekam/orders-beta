import { findProduct } from "../catalog/index.js";
import { idNumber, type State } from "../storage/index.js";

export interface ReturnsReportRow {
  month: string;
  productId: string;
  sku: string;
  name: string;
  units: number;
  refundCents: number;
}

/** Approved returns only, grouped by UTC month of decidedAt and product (q4=c). */
export function buildReturnsReport(state: State): ReturnsReportRow[] {
  const rows = new Map<string, ReturnsReportRow>();
  for (const ret of state.returns) {
    if (ret.status !== "approved" || !ret.decidedAt) continue;
    const month = ret.decidedAt.slice(0, 7);
    for (const line of ret.lines) {
      const key = `${month}|${line.productId}`;
      let row = rows.get(key);
      if (!row) {
        const product = findProduct(state, line.productId);
        row = {
          month,
          productId: line.productId,
          sku: product?.sku ?? "",
          name: product?.name ?? "",
          units: 0,
          refundCents: 0,
        };
        rows.set(key, row);
      }
      row.units += line.quantity;
      row.refundCents += line.refundCents;
    }
  }
  return [...rows.values()].sort(
    (a, b) => a.month.localeCompare(b.month) || idNumber(a.productId) - idNumber(b.productId),
  );
}
