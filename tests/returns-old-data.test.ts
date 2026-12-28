import { afterEach, describe, expect, it } from "vitest";
import { seedState } from "../src/seed.js";
import { KEYS, startTestServer, type TestServer } from "./helpers.js";

let t: TestServer;
afterEach(() => t.close());

describe("data file written before returns existed (acceptance 34)", () => {
  it("serves empty return lists and unchanged orders", async () => {
    const state: any = seedState();
    delete state.returns;
    const line = {
      productId: "prod_2",
      name: "Logo t-shirt",
      unitPriceCents: 2450,
      quantity: 3,
      subtotalCents: 7350,
      discountCents: 0,
      taxCents: 515,
      totalCents: 7865,
    };
    const base = {
      accountId: "acct-alice",
      region: "US",
      lines: [line],
      discounts: [],
      subtotalCents: 7350,
      discountCents: 0,
      taxCents: 515,
      totalCents: 7865,
      createdAt: "2026-01-02T00:00:00.000Z",
      updatedAt: "2026-01-02T00:00:00.000Z",
    };
    state.orders = [
      { id: "ord_1", status: "paid", ...base },
      { id: "ord_2", status: "pending", ...base },
    ];
    state.counters["order"] = 2;
    t = await startTestServer({ initialData: state });

    const list = await t.call(KEYS.alice, "GET", "/returns");
    expect(list.status).toBe(200);
    expect(list.body).toEqual({ items: [], nextCursor: null });

    const report = await t.call(KEYS.admin, "GET", "/reports/returns");
    expect(report.status).toBe(200);
    expect(report.body).toEqual({ items: [] });

    const order = await t.call(KEYS.alice, "GET", "/orders/ord_1");
    expect(order.status).toBe(200);
    expect(order.body.id).toBe("ord_1");
    expect(order.body.status).toBe("paid");
    expect(order.body.totalCents).toBe(7865);
    expect(order.body).not.toHaveProperty("paidAt");
  });
});
