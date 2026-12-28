import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { KEYS, startTestServer, type TestServer } from "../helpers.js";

let t: TestServer;
beforeEach(async () => {
  t = await startTestServer();
});
afterEach(() => t.close());

describe("GET /orders, as agreed with partners", () => {
  it("returns 50 orders for limit=50", async () => {
    for (let i = 0; i < 60; i++) {
      const res = await t.call(KEYS.alice, "POST", "/orders", {
        region: "US",
        lines: [{ productId: "prod_4", quantity: 1 }],
      });
      expect(res.status).toBe(201);
    }
    const page = await t.call(KEYS.alice, "GET", "/orders?limit=50");
    expect(page.status).toBe(200);
    expect(page.body.items).toHaveLength(50);
    expect(page.body.total).toBe(60);
  });
});
