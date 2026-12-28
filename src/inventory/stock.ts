import { notFound, unprocessable } from "../http/index.js";
import type { State, StockRecord } from "../storage/index.js";

export interface StockRequest {
  productId: string;
  quantity: number;
}

function stockFor(state: State, productId: string): StockRecord {
  let record = state.stock[productId];
  if (!record) {
    record = { productId, onHand: 0, reserved: 0 };
    state.stock[productId] = record;
  }
  return record;
}

export function availableOf(record: StockRecord): number {
  return record.onHand - record.reserved;
}

/** Reserves stock for every request, or throws and reserves nothing. */
export function reserveStock(state: State, requests: StockRequest[]): void {
  const wanted = new Map<string, number>();
  for (const request of requests) {
    wanted.set(request.productId, (wanted.get(request.productId) ?? 0) + request.quantity);
  }
  for (const [productId, quantity] of wanted) {
    const available = availableOf(stockFor(state, productId));
    if (available < quantity) {
      throw unprocessable("insufficient_stock", `only ${Math.max(available, 0)} of ${productId} available`);
    }
  }
  for (const [productId, quantity] of wanted) {
    stockFor(state, productId).reserved += quantity;
  }
}

export function releaseStock(state: State, requests: StockRequest[]): void {
  for (const request of requests) {
    const record = stockFor(state, request.productId);
    record.reserved = Math.max(record.reserved - request.quantity, 0);
  }
}

/** Turns reserved units into shipped units: on-hand and reserved both drop. */
export function consumeStock(state: State, requests: StockRequest[]): void {
  for (const request of requests) {
    const record = stockFor(state, request.productId);
    record.onHand = Math.max(record.onHand - request.quantity, 0);
    record.reserved = Math.max(record.reserved - request.quantity, 0);
  }
}

/** Returned units go back on the shelf: on-hand rises, reserved is untouched. */
export function restockStock(state: State, requests: StockRequest[]): void {
  for (const request of requests) {
    stockFor(state, request.productId).onHand += request.quantity;
  }
}

export function setOnHand(state: State, productId: string, onHand: number): StockRecord {
  if (!state.products.some((p) => p.id === productId)) throw notFound("product not found");
  const record = stockFor(state, productId);
  if (onHand < record.reserved) {
    throw unprocessable("below_reserved", `${record.reserved} units are reserved`);
  }
  record.onHand = onHand;
  return record;
}
