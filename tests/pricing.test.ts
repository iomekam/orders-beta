import { describe, expect, it } from "vitest";
import { priceOrder, resolveDiscounts, roundHalfUp, taxRateBps } from "../src/pricing/index.js";

const line = (productId: string, unitPriceCents: number, quantity: number) => ({
  productId,
  name: productId,
  unitPriceCents,
  quantity,
});

describe("roundHalfUp", () => {
  it("rounds halves up and everything else to nearest", () => {
    expect(roundHalfUp(5, 10)).toBe(1);
    expect(roundHalfUp(4, 10)).toBe(0);
    expect(roundHalfUp(15, 10)).toBe(2);
    expect(roundHalfUp(14, 10)).toBe(1);
  });
});

describe("taxRateBps", () => {
  it("knows US and EU", () => {
    expect(taxRateBps("US")).toBe(700);
    expect(taxRateBps("EU")).toBe(2000);
  });

  it("rejects an unknown region", () => {
    expect(() => taxRateBps("XX")).toThrow(/unsupported region/);
  });
});

describe("resolveDiscounts", () => {
  it("resolves codes case-insensitively", () => {
    expect(resolveDiscounts(["save10"])).toEqual([{ code: "SAVE10", kind: "percent", value: 10 }]);
  });

  it("rejects unknown codes", () => {
    expect(() => resolveDiscounts(["NOPE"])).toThrow(/unknown discount code/);
  });
});

describe("priceOrder", () => {
  it("prices lines with tax and no discount", () => {
    const priced = priceOrder([line("a", 1000, 2), line("b", 500, 1)], "US", []);
    expect(priced.subtotalCents).toBe(2500);
    expect(priced.taxCents).toBe(175);
    expect(priced.totalCents).toBe(2675);
    expect(priced.lines.map((l) => l.totalCents)).toEqual([2140, 535]);
  });

  it("applies a percentage discount per line before tax", () => {
    const priced = priceOrder([line("a", 1000, 1)], "EU", resolveDiscounts(["SAVE10"]));
    expect(priced.discountCents).toBe(100);
    expect(priced.taxCents).toBe(180);
    expect(priced.totalCents).toBe(1080);
  });

  it("spreads a fixed discount across lines in proportion", () => {
    const priced = priceOrder([line("a", 3000, 1), line("b", 1000, 1)], "US", resolveDiscounts(["WELCOME5"]));
    expect(priced.lines.map((l) => l.discountCents)).toEqual([375, 125]);
  });

  it("allocates a fixed discount so the line cuts sum exactly to the code value", () => {
    // per-line half-up gave 80 + 303 + 116 = 499 for these lines
    const priced = priceOrder(
      [line("a", 1299, 1), line("b", 4900, 1), line("c", 1875, 1)],
      "US",
      resolveDiscounts(["WELCOME5"]),
    );
    expect(priced.lines.map((l) => l.discountCents)).toEqual([81, 303, 116]);
    expect(priced.discountCents).toBe(500);
  });

  it("breaks allocation ties by line order and always sums to the value", () => {
    for (const prices of [[1299, 4900, 1875], [333, 333, 334], [999, 1, 2500, 7], [1250, 1250, 1250]]) {
      const p = priceOrder(prices.map((c, i) => line(`p${i}`, c, 1)), "US", resolveDiscounts(["WELCOME5"]));
      expect(p.lines.reduce((acc, l) => acc + l.discountCents, 0)).toBe(500);
    }
    const even = priceOrder([line("a", 1000, 1), line("b", 1000, 1), line("c", 1000, 1)], "US", resolveDiscounts(["WELCOME5"]));
    expect(even.lines.map((l) => l.discountCents)).toEqual([167, 167, 166]);
  });

  it("rounds half-up at line level", () => {
    // 333 * 7% = 23.31 -> 23 ; 250 * 7% = 17.5 -> 18
    const priced = priceOrder([line("a", 333, 1), line("b", 250, 1)], "US", []);
    expect(priced.lines.map((l) => l.taxCents)).toEqual([23, 18]);
    expect(priced.taxCents).toBe(41);
  });
});
