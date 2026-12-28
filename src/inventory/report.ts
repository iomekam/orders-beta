import { allProducts } from "../catalog/index.js";
import type { State } from "../storage/index.js";

export interface StockReportRow {
  productId: string;
  sku: string;
  name: string;
  onHand: number;
}

export function buildStockReport(state: State): StockReportRow[] {
  return allProducts(state).map((product) => ({
    productId: product.id,
    sku: product.sku,
    name: product.name,
    onHand: state.stock[product.id]?.onHand ?? 0,
  }));
}
