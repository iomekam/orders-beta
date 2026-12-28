import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { KEYS, startTestServer, type TestServer } from "./helpers.js";

let t: TestServer;
beforeEach(async () => {
  t = await startTestServer();
});
afterEach(() => t.close());

describe("GET /returns validation (acceptance 26, API-1)", () => {
  it.each(["limit=0", "limit=201", "cursor=garbage"])("%s -> 422 validation_failed", async (q) => {
    const res = await t.call(KEYS.alice, "GET", `/returns?${q}`);
    expect(res.status).toBe(422);
    expect(res.body.error.code).toBe("validation_failed");
    expect(typeof res.body.error.message).toBe("string");
  });
});

describe("GET /orders keeps offset paging (acceptance 35, CON-1)", () => {
  it("returns items, total, limit, offset", async () => {
    const created = await t.call(KEYS.alice, "POST", "/orders", {
      region: "US",
      lines: [{ productId: "prod_4", quantity: 1 }],
    });
    expect(created.status).toBe(201);
    const res = await t.call(KEYS.alice, "GET", "/orders?limit=10&offset=0");
    expect(res.status).toBe(200);
    expect(res.body.items).toHaveLength(1);
    expect(res.body.total).toBe(1);
    expect(res.body.limit).toBe(10);
    expect(res.body.offset).toBe(0);
  });
});
