import { roundHalfUp, taxRateBps } from "../pricing/index.js";
import type { OrderLineRecord, OrderRecord, OrderStatus } from "../storage/index.js";

export interface OrderView {
  id: string;
  accountId: string;
  status: OrderStatus;
  region: string;
  lines: OrderLineRecord[];
  discountCodes: string[];
  subtotalCents: number;
  discountCents: number;
  taxCents: number;
  totalCents: number;
  createdAt: string;
  updatedAt: string;
}

export interface OrderSummaryView {
  id: string;
  status: OrderStatus;
  region: string;
  itemCount: number;
  subtotalCents: number;
  discountCents: number;
  taxCents: number;
  totalCents: number;
  createdAt: string;
}

/** Full order as returned by the detail endpoint, using the stored line totals. */
export function serializeOrder(order: OrderRecord): OrderView {
  return {
    id: order.id,
    accountId: order.accountId,
    status: order.status,
    region: order.region,
    lines: order.lines,
    discountCodes: order.discounts.map((d) => d.code),
    subtotalCents: order.subtotalCents,
    discountCents: order.discountCents,
    taxCents: order.taxCents,
    totalCents: order.totalCents,
    createdAt: order.createdAt,
    updatedAt: order.updatedAt,
  };
}

/** Compact order as returned in lists. */
export function serializeOrderSummary(order: OrderRecord): OrderSummaryView {
  const subtotalCents = order.lines.reduce((acc, l) => acc + l.unitPriceCents * l.quantity, 0);
  let remaining = subtotalCents;
  for (const discount of order.discounts) {
    remaining -=
      discount.kind === "percent" ? roundHalfUp(remaining * discount.value, 100) : discount.value;
  }
  const taxCents = roundHalfUp(remaining * taxRateBps(order.region), 10_000);
  return {
    id: order.id,
    status: order.status,
    region: order.region,
    itemCount: order.lines.reduce((acc, l) => acc + l.quantity, 0),
    subtotalCents,
    discountCents: subtotalCents - remaining,
    taxCents,
    totalCents: remaining + taxCents,
    createdAt: order.createdAt,
  };
}
