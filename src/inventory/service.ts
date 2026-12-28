import { asObject, reqInt } from "../http/index.js";
import type { Store } from "../storage/index.js";
import { buildStockReport, type StockReportRow } from "./report.js";
import { availableOf, setOnHand } from "./stock.js";

export interface StockLevel {
  productId: string;
  onHand: number;
  reserved: number;
  available: number;
}

export class InventoryService {
  constructor(private readonly store: Store) {}

  setOnHand(productId: string, input: unknown): StockLevel {
    const onHand = reqInt(asObject(input), "onHand", 0, 1_000_000);
    return this.store.transaction((state) => {
      const record = setOnHand(state, productId, onHand);
      return {
        productId,
        onHand: record.onHand,
        reserved: record.reserved,
        available: availableOf(record),
      };
    });
  }

  stockReport(): { items: StockReportRow[] } {
    return { items: buildStockReport(this.store.read()) };
  }
}
