import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { KEYS, startTestServer, type TestServer } from "./helpers.js";

let t: TestServer;
beforeAll(async () => {
  t = await startTestServer();
});
afterAll(() => t.close());

describe("GET /products", () => {
  it("lists products and hides discontinued ones", async () => {
    const res = await t.call(KEYS.alice, "GET", "/products");
    expect(res.status).toBe(200);
    expect(res.body.items.map((p: { sku: string }) => p.sku)).toEqual(["MUG-01", "TEE-01", "CAP-01", "PEN-01"]);
    expect(res.body.nextCursor).toBeNull();
  });

  it("paginates with limit and cursor", async () => {
    const first = await t.call(KEYS.alice, "GET", "/products?limit=3");
    expect(first.body.items).toHaveLength(3);
    expect(first.body.nextCursor).toEqual(expect.any(String));
    const second = await t.call(KEYS.alice, "GET", `/products?limit=3&cursor=${first.body.nextCursor}`);
    expect(second.body.items.map((p: { sku: string }) => p.sku)).toEqual(["PEN-01"]);
    expect(second.body.nextCursor).toBeNull();
  });

  it("filters by name search", async () => {
    const res = await t.call(KEYS.alice, "GET", "/products?q=PEN");
    expect(res.body.items.map((p: { sku: string }) => p.sku)).toEqual(["PEN-01"]);
  });

  it("rejects an invalid limit with the error envelope", async () => {
    const res = await t.call(KEYS.alice, "GET", "/products?limit=0");
    expect(res.status).toBe(422);
    expect(res.body).toEqual({ error: { code: "validation_failed", message: expect.any(String) } });
  });
});

describe("GET /products/:id", () => {
  it("returns a product", async () => {
    const res = await t.call(KEYS.alice, "GET", "/products/prod_1");
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ id: "prod_1", name: "Ceramic mug", priceCents: 1299 });
  });

  it("returns 404 for an unknown product", async () => {
    const res = await t.call(KEYS.alice, "GET", "/products/prod_999");
    expect(res.status).toBe(404);
    expect(res.body.error.code).toBe("not_found");
  });
});

describe("product administration", () => {
  it("lets an admin create and update a product", async () => {
    const created = await t.call(KEYS.admin, "POST", "/products", { sku: "NEW-1", name: "Notebook", priceCents: 899 });
    expect(created.status).toBe(201);
    const updated = await t.call(KEYS.admin, "PATCH", `/products/${created.body.id}`, { priceCents: 949 });
    expect(updated.body.priceCents).toBe(949);
  });

  it("rejects a duplicate sku", async () => {
    const res = await t.call(KEYS.admin, "POST", "/products", { sku: "MUG-01", name: "Dup", priceCents: 1 });
    expect(res.status).toBe(409);
    expect(res.body.error.code).toBe("duplicate_sku");
  });

  it("hides admin endpoints from customers", async () => {
    const res = await t.call(KEYS.alice, "POST", "/products", { sku: "X", name: "X", priceCents: 1 });
    expect(res.status).toBe(404);
  });
});
