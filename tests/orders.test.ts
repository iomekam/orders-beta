import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { KEYS, startTestServer, type TestServer } from "./helpers.js";

let t: TestServer;
beforeEach(async () => {
  t = await startTestServer();
});
afterEach(() => t.close());

const order = (lines: { productId: string; quantity: number }[], extra: object = {}) => ({
  region: "US",
  lines,
  ...extra,
});

describe("POST /orders", () => {
  it("creates a pending order with priced lines", async () => {
    const res = await t.call(KEYS.alice, "POST", "/orders", order([{ productId: "prod_1", quantity: 2 }]));
    expect(res.status).toBe(201);
    expect(res.body).toMatchObject({
      id: "ord_1",
      accountId: "acct-alice",
      status: "pending",
      subtotalCents: 2598,
      taxCents: 182,
      totalCents: 2780,
    });
    expect(res.body.lines[0]).toMatchObject({ name: "Ceramic mug", unitPriceCents: 1299, totalCents: 2780 });
  });

  it("applies discount codes", async () => {
    const res = await t.call(
      KEYS.alice,
      "POST",
      "/orders",
      order([{ productId: "prod_4", quantity: 10 }], { discountCodes: ["SAVE25"] }),
    );
    expect(res.body.discountCents).toBe(998);
    expect(res.body.discountCodes).toEqual(["SAVE25"]);
    expect(res.body.totalCents).toBe(3201);
  });

  it("rejects an unknown region", async () => {
    const res = await t.call(KEYS.alice, "POST", "/orders", order([{ productId: "prod_1", quantity: 1 }], { region: "ZZ" }));
    expect(res.status).toBe(422);
    expect(res.body.error.code).toBe("unknown_region");
  });

  it("rejects an unknown discount code", async () => {
    const res = await t.call(KEYS.alice, "POST", "/orders", order([{ productId: "prod_1", quantity: 1 }], { discountCodes: ["BOGUS"] }));
    expect(res.status).toBe(422);
    expect(res.body.error.code).toBe("unknown_discount_code");
  });

  it("rejects discontinued and unknown products", async () => {
    const old = await t.call(KEYS.alice, "POST", "/orders", order([{ productId: "prod_5", quantity: 1 }]));
    expect(old.body.error.code).toBe("product_unavailable");
    const missing = await t.call(KEYS.alice, "POST", "/orders", order([{ productId: "prod_77", quantity: 1 }]));
    expect(missing.body.error.code).toBe("unknown_product");
  });

  it("validates the body", async () => {
    const res = await t.call(KEYS.alice, "POST", "/orders", { region: "US", lines: [] });
    expect(res.status).toBe(422);
    expect(res.body.error.code).toBe("validation_failed");
  });

  it("rejects insufficient stock and leaves stock untouched", async () => {
    const res = await t.call(KEYS.alice, "POST", "/orders", order([{ productId: "prod_5", quantity: 1 }, { productId: "prod_3", quantity: 41 }]));
    expect(res.status).toBe(422);
    const report = await t.call(KEYS.admin, "POST", "/products/prod_3/stock", { onHand: 40 });
    expect(report.body.reserved).toBe(0);
  });
});

describe("GET /orders/:id", () => {
  it("returns the owner's order", async () => {
    await t.call(KEYS.alice, "POST", "/orders", order([{ productId: "prod_2", quantity: 1 }]));
    const res = await t.call(KEYS.alice, "GET", "/orders/ord_1");
    expect(res.status).toBe(200);
    expect(res.body.id).toBe("ord_1");
  });

  it("returns 404 for another account's order", async () => {
    await t.call(KEYS.alice, "POST", "/orders", order([{ productId: "prod_2", quantity: 1 }]));
    const res = await t.call(KEYS.bob, "GET", "/orders/ord_1");
    expect(res.status).toBe(404);
    expect(res.body.error.code).toBe("not_found");
  });
});

describe("GET /orders", () => {
  it("lists only the caller's orders, newest first", async () => {
    await t.call(KEYS.alice, "POST", "/orders", order([{ productId: "prod_1", quantity: 1 }]));
    t.clock.advance(1000);
    await t.call(KEYS.bob, "POST", "/orders", order([{ productId: "prod_1", quantity: 1 }]));
    t.clock.advance(1000);
    await t.call(KEYS.alice, "POST", "/orders", order([{ productId: "prod_2", quantity: 1 }]));
    const res = await t.call(KEYS.alice, "GET", "/orders");
    expect(res.status).toBe(200);
    expect(res.body.items.map((o: { id: string }) => o.id)).toEqual(["ord_3", "ord_1"]);
    expect(res.body.total).toBe(2);
  });

  it("pages with limit and offset", async () => {
    for (let i = 0; i < 3; i++) {
      await t.call(KEYS.alice, "POST", "/orders", order([{ productId: "prod_4", quantity: 1 }]));
      t.clock.advance(1000);
    }
    const res = await t.call(KEYS.alice, "GET", "/orders?limit=2&offset=1");
    expect(res.body.items.map((o: { id: string }) => o.id)).toEqual(["ord_2", "ord_1"]);
  });

  it("filters by status", async () => {
    await t.call(KEYS.alice, "POST", "/orders", order([{ productId: "prod_4", quantity: 1 }]));
    await t.call(KEYS.alice, "POST", "/orders", order([{ productId: "prod_4", quantity: 1 }]));
    await t.call(KEYS.alice, "POST", "/orders/ord_1/pay");
    const res = await t.call(KEYS.alice, "GET", "/orders?status=paid");
    expect(res.body.items.map((o: { id: string }) => o.id)).toEqual(["ord_1"]);
    const bad = await t.call(KEYS.alice, "GET", "/orders?status=weird");
    expect(bad.status).toBe(422);
  });

  it("shows the same total as the order page for a discounted order", async () => {
    await t.call(KEYS.alice, "POST", "/orders", order([{ productId: "prod_1", quantity: 1 }], { discountCodes: ["SAVE10"] }));
    const list = await t.call(KEYS.alice, "GET", "/orders");
    const detail = await t.call(KEYS.alice, "GET", "/orders/ord_1");
    expect(list.body.items[0].totalCents).toBe(detail.body.totalCents);
  });
});

describe("pay and cancel", () => {
  it("pays a pending order", async () => {
    await t.call(KEYS.alice, "POST", "/orders", order([{ productId: "prod_1", quantity: 1 }]));
    const res = await t.call(KEYS.alice, "POST", "/orders/ord_1/pay");
    expect(res.body.status).toBe("paid");
  });

  it("consumes the reservation when an order is paid", async () => {
    await t.call(KEYS.alice, "POST", "/orders", order([{ productId: "prod_1", quantity: 4 }]));
    const before = await t.call(KEYS.admin, "POST", "/products/prod_1/stock", { onHand: 100 });
    expect(before.body).toMatchObject({ onHand: 100, reserved: 4, available: 96 });
    await t.call(KEYS.alice, "POST", "/orders/ord_1/pay");
    const after = await t.call(KEYS.admin, "POST", "/products/prod_1/stock", { onHand: 96 });
    expect(after.body).toEqual({ productId: "prod_1", onHand: 96, reserved: 0, available: 96 });
    const report = await t.call(KEYS.admin, "GET", "/reports/stock");
    expect(report.body.items.find((r: any) => r.productId === "prod_1").onHand).toBe(96);
    expect(report.body.items.find((r: any) => r.productId === "prod_5").onHand).toBe(12);
  });

  it("cancels a pending order and releases its stock", async () => {
    await t.call(KEYS.alice, "POST", "/orders", order([{ productId: "prod_3", quantity: 40 }]));
    const blocked = await t.call(KEYS.bob, "POST", "/orders", order([{ productId: "prod_3", quantity: 1 }]));
    expect(blocked.body.error.code).toBe("insufficient_stock");
    const res = await t.call(KEYS.alice, "POST", "/orders/ord_1/cancel");
    expect(res.body.status).toBe("cancelled");
    const again = await t.call(KEYS.bob, "POST", "/orders", order([{ productId: "prod_3", quantity: 1 }]));
    expect(again.status).toBe(201);
  });

  it("refuses to cancel a paid order", async () => {
    await t.call(KEYS.alice, "POST", "/orders", order([{ productId: "prod_1", quantity: 1 }]));
    await t.call(KEYS.alice, "POST", "/orders/ord_1/pay");
    const res = await t.call(KEYS.alice, "POST", "/orders/ord_1/cancel");
    expect(res.status).toBe(409);
    expect(res.body.error.code).toBe("invalid_state");
  });

  it("does not let another account cancel", async () => {
    await t.call(KEYS.alice, "POST", "/orders", order([{ productId: "prod_1", quantity: 1 }]));
    const res = await t.call(KEYS.bob, "POST", "/orders/ord_1/cancel");
    expect(res.status).toBe(404);
  });
});
