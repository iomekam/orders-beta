import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { emptyState } from "../src/storage/index.js";
import { releaseStock, reserveStock, restockStock, setOnHand } from "../src/inventory/index.js";
import { KEYS, startTestServer, type TestServer } from "./helpers.js";

describe("stock functions", () => {
  const state = () => {
    const s = emptyState();
    s.products.push({ id: "p", sku: "P", name: "P", priceCents: 1, discontinued: false, createdAt: "" });
    s.stock["p"] = { productId: "p", onHand: 5, reserved: 0 };
    return s;
  };

  it("reserves and releases", () => {
    const s = state();
    reserveStock(s, [{ productId: "p", quantity: 3 }]);
    expect(s.stock["p"]?.reserved).toBe(3);
    releaseStock(s, [{ productId: "p", quantity: 3 }]);
    expect(s.stock["p"]?.reserved).toBe(0);
  });

  it("restocks on-hand and leaves reserved alone", () => {
    const s = state();
    reserveStock(s, [{ productId: "p", quantity: 2 }]);
    restockStock(s, [
      { productId: "p", quantity: 3 },
      { productId: "p", quantity: 1 },
    ]);
    expect(s.stock["p"]?.onHand).toBe(9);
    expect(s.stock["p"]?.reserved).toBe(2);
  });

  it("refuses to over-reserve and changes nothing", () => {
    const s = state();
    expect(() =>
      reserveStock(s, [
        { productId: "p", quantity: 2 },
        { productId: "p", quantity: 4 },
      ]),
    ).toThrow(/available/);
    expect(s.stock["p"]?.reserved).toBe(0);
  });

  it("will not set on-hand below what is reserved", () => {
    const s = state();
    reserveStock(s, [{ productId: "p", quantity: 4 }]);
    expect(() => setOnHand(s, "p", 3)).toThrow(/reserved/);
  });
});

describe("stock endpoints", () => {
  let t: TestServer;
  beforeEach(async () => {
    t = await startTestServer();
  });
  afterEach(() => t.close());

  it("reports on-hand quantity for every product, admin only", async () => {
    const res = await t.call(KEYS.admin, "GET", "/reports/stock");
    expect(res.status).toBe(200);
    expect(res.body.items).toHaveLength(5);
    expect(res.body.items[0]).toEqual({ productId: "prod_1", sku: "MUG-01", name: "Ceramic mug", onHand: 100 });
    const denied = await t.call(KEYS.alice, "GET", "/reports/stock");
    expect(denied.status).toBe(404);
  });

  it("lets an admin set on-hand and shows reservations", async () => {
    await t.call(KEYS.alice, "POST", "/orders", { region: "US", lines: [{ productId: "prod_1", quantity: 4 }] });
    const res = await t.call(KEYS.admin, "POST", "/products/prod_1/stock", { onHand: 50 });
    expect(res.body).toEqual({ productId: "prod_1", onHand: 50, reserved: 4, available: 46 });
  });

  it("rejects a negative on-hand", async () => {
    const res = await t.call(KEYS.admin, "POST", "/products/prod_1/stock", { onHand: -1 });
    expect(res.status).toBe(422);
  });
});
