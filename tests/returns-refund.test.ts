import { describe, expect, it } from "vitest";
import { lineRefundCents } from "../src/returns/refund.js";
import type { OrderLineRecord } from "../src/storage/index.js";

const mkLine = (totalCents: number, quantity: number): OrderLineRecord => ({
  productId: "prod_1",
  name: "p",
  unitPriceCents: 0,
  quantity,
  subtotalCents: totalCents,
  discountCents: 0,
  taxCents: 0,
  totalCents,
});

describe("lineRefundCents", () => {
  const line = mkLine(7865, 3);

  it("refunds 2622, 2621, 2622 for three single-unit returns", () => {
    const a = lineRefundCents(line, 1, 0, 0);
    const b = lineRefundCents(line, 1, 1, a);
    const c = lineRefundCents(line, 1, 2, a + b);
    expect([a, b, c]).toEqual([2622, 2621, 2622]);
  });

  it("refunds 5243 then 2622 for a two-unit then one-unit return", () => {
    const a = lineRefundCents(line, 2, 0, 0);
    const b = lineRefundCents(line, 1, 2, a);
    expect([a, b]).toEqual([5243, 2622]);
  });

  it("a full return equals the line total", () => {
    expect(lineRefundCents(line, 3, 0, 0)).toBe(7865);
  });

  it("sums to exactly T when a return was refused in between", () => {
    // A (2622) is requested, B (2621) after it, then A is refused: only B counts.
    const b = lineRefundCents(line, 1, 1, 2622);
    expect(b).toBe(2621);
    const c = lineRefundCents(line, 1, 1, b);
    const d = lineRefundCents(line, 1, 2, b + c);
    expect([c, d]).toEqual([2622, 2622]);
    expect(b + c + d).toBe(7865);
  });

  it("is never negative", () => {
    expect(lineRefundCents(mkLine(1, 3), 1, 1, 5)).toBe(0);
  });
});
