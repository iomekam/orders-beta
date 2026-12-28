import type { DiscountApplication, OrderLineRecord } from "../storage/index.js";
import { percentOf, roundHalfUp } from "./money.js";
import { taxRateBps } from "./tax.js";

export interface PricingLineInput {
  productId: string;
  name: string;
  unitPriceCents: number;
  quantity: number;
}

export interface PricedOrder {
  lines: OrderLineRecord[];
  subtotalCents: number;
  discountCents: number;
  taxCents: number;
  totalCents: number;
}

/**
 * Prices an order line by line. Discounts are applied in the order given, each
 * against what is left of the line; tax is charged on the discounted line.
 */
export function priceOrder(
  inputs: PricingLineInput[],
  region: string,
  discounts: DiscountApplication[],
): PricedOrder {
  const rate = taxRateBps(region);
  const bases = inputs.map((l) => l.unitPriceCents * l.quantity);
  const running = [...bases];
  const lineDiscounts = bases.map(() => 0);

  for (const discount of discounts) {
    const cuts = discountCuts(running, discount);
    cuts.forEach((cut, i) => {
      running[i] = (running[i] as number) - cut;
      lineDiscounts[i] = (lineDiscounts[i] as number) + cut;
    });
  }

  const lines = inputs.map((input, i): OrderLineRecord => {
    const subtotalCents = bases[i] as number;
    const discountCents = lineDiscounts[i] as number;
    const net = subtotalCents - discountCents;
    const taxCents = roundHalfUp(net * rate, 10_000);
    return {
      productId: input.productId,
      name: input.name,
      unitPriceCents: input.unitPriceCents,
      quantity: input.quantity,
      subtotalCents,
      discountCents,
      taxCents,
      totalCents: net + taxCents,
    };
  });

  const sum = (pick: (l: OrderLineRecord) => number) => lines.reduce((acc, l) => acc + pick(l), 0);
  return {
    lines,
    subtotalCents: sum((l) => l.subtotalCents),
    discountCents: sum((l) => l.discountCents),
    taxCents: sum((l) => l.taxCents),
    totalCents: sum((l) => l.totalCents),
  };
}

function discountCuts(running: number[], discount: DiscountApplication): number[] {
  if (discount.kind === "percent") {
    return running.map((amount) => percentOf(amount, discount.value));
  }
  const total = running.reduce((acc, amount) => acc + amount, 0);
  if (total <= 0) return running.map(() => 0);
  return allocateProportionally(discount.value, running, total);
}

/**
 * Splits `value` cents across `amounts` in proportion to each amount so the
 * parts sum to `value` exactly: every line gets its floored share, then the
 * leftover cents go to the largest fractional remainders, ties by line order.
 */
function allocateProportionally(value: number, amounts: number[], total: number): number[] {
  const parts = amounts.map((amount) => {
    const scaled = value * amount;
    const share = Math.floor(scaled / total);
    return { share, remainder: scaled - share * total };
  });
  let leftover = value - parts.reduce((acc, p) => acc + p.share, 0);
  const order = parts
    .map((_, i) => i)
    .sort((a, b) => (parts[b] as { remainder: number }).remainder - (parts[a] as { remainder: number }).remainder || a - b);
  for (const i of order) {
    if (leftover <= 0) break;
    (parts[i] as { share: number }).share += 1;
    leftover -= 1;
  }
  return parts.map((p) => p.share);
}
