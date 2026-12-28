import { readFileSync, writeFileSync } from "node:fs";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { KEYS, startTestServer, type TestServer } from "./helpers.js";

const DAY_MS = 24 * 60 * 60 * 1000;

let t: TestServer;
beforeEach(async () => {
  t = await startTestServer();
});
afterEach(() => t.close());

const placeAndPay = async (lines = [{ productId: "prod_2", quantity: 3 }], discountCodes: string[] = []) => {
  const order = await t.call(KEYS.alice, "POST", "/orders", { region: "US", lines, discountCodes });
  expect(order.status).toBe(201);
  const paid = await t.call(KEYS.alice, "POST", `/orders/${order.body.id}/pay`);
  expect(paid.status).toBe(200);
  return order.body.id as string;
};
const requestReturn = (orderId: string, productId: string, quantity: number, key: string = KEYS.alice) =>
  t.call(key, "POST", `/orders/${orderId}/returns`, { lines: [{ productId, quantity }] });
const stock = async (productId: string) => {
  const res = await t.call(KEYS.admin, "GET", "/reports/stock");
  return res.body.items.find((i: any) => i.productId === productId);
};
const reserved = (productId: string) => JSON.parse(readFileSync(t.dataFile, "utf8")).stock[productId].reserved;

describe("requesting a return: refund amount (acceptance 1-6)", () => {
  it("1: returns the requested return with the full line refund", async () => {
    await placeAndPay();
    const res = await requestReturn("ord_1", "prod_2", 3);
    expect(res.status).toBe(201);
    expect(res.body).toMatchObject({
      status: "requested",
      orderId: "ord_1",
      accountId: "acct-alice",
      decidedAt: null,
      lines: [{ productId: "prod_2", quantity: 3, refundCents: 7865 }],
      refundCents: 7865,
    });
  });

  it("2: three single-unit returns refund 2622, 2621, 2622", async () => {
    await placeAndPay();
    const refunds = [];
    for (let i = 0; i < 3; i++) refunds.push((await requestReturn("ord_1", "prod_2", 1)).body.refundCents);
    expect(refunds).toEqual([2622, 2621, 2622]);
  });

  it("3: 2 units then 1 unit refund 5243 and 2622", async () => {
    await placeAndPay();
    const a = await requestReturn("ord_1", "prod_2", 2);
    const b = await requestReturn("ord_1", "prod_2", 1);
    expect([a.body.refundCents, b.body.refundCents]).toEqual([5243, 2622]);
  });

  it("4: refunds the price paid including discount and tax", async () => {
    await placeAndPay([{ productId: "prod_4", quantity: 10 }], ["SAVE25"]);
    const res = await requestReturn("ord_1", "prod_4", 10);
    expect(res.status).toBe(201);
    expect(res.body.refundCents).toBe(3201);
  });

  it("5: ignores a later catalog price change", async () => {
    await placeAndPay();
    const patch = await t.call(KEYS.admin, "PATCH", "/products/prod_2", { priceCents: 9999 });
    expect(patch.status).toBe(200);
    const res = await requestReturn("ord_1", "prod_2", 1);
    expect(res.body.refundCents).toBe(2622);
  });

  it("6: a two-line return refunds the sum of its line refunds", async () => {
    await placeAndPay([
      { productId: "prod_2", quantity: 3 },
      { productId: "prod_4", quantity: 5 },
    ]);
    const res = await t.call(KEYS.alice, "POST", "/orders/ord_1/returns", {
      lines: [
        { productId: "prod_2", quantity: 2 },
        { productId: "prod_4", quantity: 3 },
      ],
    });
    expect(res.status).toBe(201);
    expect(res.body.lines).toHaveLength(2);
    const sum = res.body.lines.reduce((n: number, l: any) => n + l.refundCents, 0);
    expect(res.body.refundCents).toBe(sum);
    expect(res.body.lines[0].refundCents).toBe(5243);
  });
});

describe("requesting a return: window and state (acceptance 7-10)", () => {
  it("7: exactly 30 days after payment is accepted", async () => {
    await placeAndPay();
    t.clock.advance(30 * DAY_MS);
    expect((await requestReturn("ord_1", "prod_2", 1)).status).toBe(201);
  });

  it("8: 30 days plus 1 ms is refused and creates no return", async () => {
    await placeAndPay();
    t.clock.advance(30 * DAY_MS + 1);
    const res = await requestReturn("ord_1", "prod_2", 1);
    expect(res.status).toBe(422);
    expect(res.body.error.code).toBe("return_window_closed");
    expect((await t.call(KEYS.admin, "GET", "/returns")).body.items).toEqual([]);
  });

  it("9: pending and cancelled orders are invalid_state", async () => {
    await t.call(KEYS.alice, "POST", "/orders", { region: "US", lines: [{ productId: "prod_2", quantity: 1 }] });
    await t.call(KEYS.alice, "POST", "/orders", { region: "US", lines: [{ productId: "prod_2", quantity: 1 }] });
    await t.call(KEYS.alice, "POST", "/orders/ord_2/cancel");
    for (const id of ["ord_1", "ord_2"]) {
      const res = await requestReturn(id, "prod_2", 1);
      expect(res.status).toBe(409);
      expect(res.body.error.code).toBe("invalid_state");
    }
  });

  it("10: a paid order with no stored payment time is return_window_closed", async () => {
    await placeAndPay();
    const data = JSON.parse(readFileSync(t.dataFile, "utf8"));
    delete data.orders[0].paidAt;
    writeFileSync(t.dataFile, JSON.stringify(data));
    const res = await requestReturn("ord_1", "prod_2", 1);
    expect(res.status).toBe(422);
    expect(res.body.error.code).toBe("return_window_closed");
  });
});

describe("requesting a return: access and validation (acceptance 11-13)", () => {
  it("11: other customers and unknown orders get 404 not_found", async () => {
    await placeAndPay();
    const bob = await requestReturn("ord_1", "prod_2", 1, KEYS.bob);
    expect(bob.status).toBe(404);
    expect(bob.body.error.code).toBe("not_found");
    expect((await requestReturn("ord_99", "prod_2", 1)).status).toBe(404);
  });

  it.each([
    ["no lines", {}],
    ["empty lines", { lines: [] }],
    ["product not on the order", { lines: [{ productId: "prod_1", quantity: 1 }] }],
    [
      "same product twice",
      {
        lines: [
          { productId: "prod_2", quantity: 1 },
          { productId: "prod_2", quantity: 1 },
        ],
      },
    ],
    ["quantity 0", { lines: [{ productId: "prod_2", quantity: 0 }] }],
    ["quantity -1", { lines: [{ productId: "prod_2", quantity: -1 }] }],
    ["quantity 1.5", { lines: [{ productId: "prod_2", quantity: 1.5 }] }],
  ])("12: %s -> 422 validation_failed", async (_name, body) => {
    await placeAndPay();
    const res = await t.call(KEYS.alice, "POST", "/orders/ord_1/returns", body);
    expect(res.status).toBe(422);
    expect(res.body.error.code).toBe("validation_failed");
  });

  it("13: a requested return holds its quantity", async () => {
    await placeAndPay();
    expect((await requestReturn("ord_1", "prod_2", 2)).status).toBe(201);
    const over = await requestReturn("ord_1", "prod_2", 2);
    expect(over.status).toBe(422);
    expect(over.body.error.code).toBe("quantity_exceeds_returnable");
    expect((await requestReturn("ord_1", "prod_2", 1)).status).toBe(201);
  });
});

describe("requesting a return: stock (acceptance 16)", () => {
  it("16: leaves on-hand and reserved stock unchanged", async () => {
    await placeAndPay();
    const before = await stock("prod_2");
    const reservedBefore = reserved("prod_2");
    expect((await requestReturn("ord_1", "prod_2", 2)).status).toBe(201);
    expect(await stock("prod_2")).toEqual(before);
    expect(reserved("prod_2")).toBe(reservedBefore);
  });
});
