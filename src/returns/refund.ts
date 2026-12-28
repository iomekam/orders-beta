import { roundHalfUp } from "../pricing/index.js";
import type { OrderLineRecord } from "../storage/index.js";

/**
 * Refund for `quantity` units of an order line (ARCH-3: integer cents, half-up
 * rounding at line level, from the stored price paid). `priorUnits` and
 * `priorRefundCents` are the units and refunds of this line's non-refused returns.
 */
export function lineRefundCents(
  line: OrderLineRecord,
  quantity: number,
  priorUnits: number,
  priorRefundCents: number,
): number {
  const target = roundHalfUp(line.totalCents * (priorUnits + quantity), line.quantity);
  return Math.max(0, target - priorRefundCents);
}
