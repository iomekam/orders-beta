import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { KEYS, startTestServer, type TestServer } from "./helpers.js";

let t: TestServer;
beforeEach(async () => {
  t = await startTestServer();
});
afterEach(() => t.close());

const placeAndPay = async () => {
  const order = await t.call(KEYS.alice, "POST", "/orders", {
    region: "US",
    lines: [
      { productId: "prod_2", quantity: 3 },
      { productId: "prod_1", quantity: 1 },
    ],
  });
  expect(order.status).toBe(201);
  expect((await t.call(KEYS.alice, "POST", `/orders/${order.body.id}/pay`)).status).toBe(200);
  return order.body.id as string;
};
const request = async (orderId: string, lines: { productId: string; quantity: number }[]) => {
  const res = await t.call(KEYS.alice, "POST", `/orders/${orderId}/returns`, { lines });
  expect(res.status).toBe(201);
  return res.body;
};
const decide = async (id: string, action: "approve" | "refuse", at: string) => {
  t.clock.set(at);
  const res = await t.call(KEYS.admin, "POST", `/returns/${id}/${action}`);
  expect(res.status).toBe(200);
  return res.body;
};
const lineRefund = (ret: any, productId: string): number =>
  ret.lines.find((l: any) => l.productId === productId).refundCents;

describe("returns report (acceptance 30-33)", () => {
  it("30: a customer gets 404", async () => {
    const res = await t.call(KEYS.alice, "GET", "/reports/returns");
    expect(res.status).toBe(404);
    expect(res.body.error.code).toBe("not_found");
  });

  it("31: approved returns are grouped by month and product in order", async () => {
    const orderId = await placeAndPay();
    const june = await request(orderId, [{ productId: "prod_2", quantity: 2 }]);
    const july = await request(orderId, [
      { productId: "prod_2", quantity: 1 },
      { productId: "prod_1", quantity: 1 },
    ]);
    const juneDone = await decide(june.id, "approve", "2026-06-10T09:00:00.000Z");
    const julyDone = await decide(july.id, "approve", "2026-07-05T09:00:00.000Z");

    const res = await t.call(KEYS.admin, "GET", "/reports/returns");
    expect(res.status).toBe(200);
    expect(res.body).toEqual({
      items: [
        {
          month: "2026-06",
          productId: "prod_2",
          sku: "TEE-01",
          name: "Logo t-shirt",
          units: 2,
          refundCents: lineRefund(juneDone, "prod_2"),
        },
        {
          month: "2026-07",
          productId: "prod_1",
          sku: "MUG-01",
          name: "Ceramic mug",
          units: 1,
          refundCents: lineRefund(julyDone, "prod_1"),
        },
        {
          month: "2026-07",
          productId: "prod_2",
          sku: "TEE-01",
          name: "Logo t-shirt",
          units: 1,
          refundCents: lineRefund(julyDone, "prod_2"),
        },
      ],
    });
  });

  it("32: a return requested in June and approved in July counts in 2026-07", async () => {
    const orderId = await placeAndPay();
    t.clock.set("2026-06-28T10:00:00.000Z");
    const ret = await request(orderId, [{ productId: "prod_2", quantity: 1 }]);
    await decide(ret.id, "approve", "2026-07-02T10:00:00.000Z");
    const res = await t.call(KEYS.admin, "GET", "/reports/returns");
    expect(res.status).toBe(200);
    expect(res.body.items.map((i: any) => [i.month, i.productId, i.units])).toEqual([["2026-07", "prod_2", 1]]);
  });

  it("33: requested and refused returns are not counted; no approved returns gives no items", async () => {
    const orderId = await placeAndPay();
    expect((await t.call(KEYS.admin, "GET", "/reports/returns")).body).toEqual({ items: [] });
    await request(orderId, [{ productId: "prod_2", quantity: 1 }]);
    const refused = await request(orderId, [{ productId: "prod_2", quantity: 1 }]);
    await decide(refused.id, "refuse", "2026-06-05T09:00:00.000Z");
    const res = await t.call(KEYS.admin, "GET", "/reports/returns");
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ items: [] });
  });
});
