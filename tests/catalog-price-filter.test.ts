import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { KEYS, startTestServer, type TestServer } from "./helpers.js";

let t: TestServer;
beforeAll(async () => {
  t = await startTestServer();
});
afterAll(() => t.close());

const skus = (body: { items: { sku: string }[] }) => body.items.map((p) => p.sku);
const get = (query: string) => t.call(KEYS.alice, "GET", `/products${query}`);
const ALL = ["MUG-01", "TEE-01", "CAP-01", "PEN-01"];

describe("GET /products price filter", () => {
  it("returns every visible product with no price params", async () => {
    const res = await get("");
    expect(res.status).toBe(200);
    expect(skus(res.body)).toEqual(ALL);
    expect(res.body.nextCursor).toBeNull();
  });

  it("includes both bounds", async () => {
    const res = await get("?minPrice=1299&maxPrice=1875");
    expect(res.status).toBe(200);
    expect(skus(res.body)).toEqual(["MUG-01", "CAP-01"]);
    expect(res.body.nextCursor).toBeNull();
  });

  it("filters with minPrice alone", async () => {
    const res = await get("?minPrice=1875");
    expect(res.status).toBe(200);
    expect(skus(res.body)).toEqual(["TEE-01", "CAP-01"]);
  });

  it("filters with maxPrice alone", async () => {
    const res = await get("?maxPrice=1299");
    expect(res.status).toBe(200);
    expect(skus(res.body)).toEqual(["MUG-01", "PEN-01"]);
  });

  it("accepts equal bounds", async () => {
    const res = await get("?minPrice=1299&maxPrice=1299");
    expect(res.status).toBe(200);
    expect(skus(res.body)).toEqual(["MUG-01"]);
  });

  it("keeps the discontinued product hidden", async () => {
    const res = await get("?minPrice=1500&maxPrice=1500");
    expect(res.status).toBe(200);
    expect(res.body.items).toEqual([]);
    expect(res.body.nextCursor).toBeNull();
  });

  it("accepts minPrice=0", async () => {
    const res = await get("?minPrice=0");
    expect(res.status).toBe(200);
    expect(skus(res.body)).toEqual(ALL);
  });

  it("accepts a large maxPrice", async () => {
    const res = await get("?maxPrice=999999999999");
    expect(res.status).toBe(200);
    expect(skus(res.body)).toEqual(ALL);
  });

  it("returns nothing for a minPrice above every price", async () => {
    const res = await get("?minPrice=999999999999");
    expect(res.status).toBe(200);
    expect(res.body.items).toEqual([]);
    expect(res.body.nextCursor).toBeNull();
  });

  it("pages over filtered results", async () => {
    const first = await get("?minPrice=1000&limit=2");
    expect(first.status).toBe(200);
    expect(skus(first.body)).toEqual(["MUG-01", "TEE-01"]);
    expect(first.body.nextCursor).toEqual(expect.any(String));
    const second = await get(`?minPrice=1000&limit=2&cursor=${first.body.nextCursor}`);
    expect(second.status).toBe(200);
    expect(skus(second.body)).toEqual(["CAP-01"]);
    expect(second.body.nextCursor).toBeNull();
  });

  it("counts only filtered items against limit", async () => {
    const res = await get("?maxPrice=2000&limit=3");
    expect(res.status).toBe(200);
    expect(skus(res.body)).toEqual(["MUG-01", "CAP-01", "PEN-01"]);
    expect(res.body.nextCursor).toBeNull();
  });

  it("combines with q", async () => {
    const hit = await get("?q=mug&maxPrice=1299");
    expect(skus(hit.body)).toEqual(["MUG-01"]);
    const miss = await get("?q=mug&maxPrice=1298");
    expect(miss.body.items).toEqual([]);
  });

  const invalid: [string, string][] = [
    ["minPrice=abc", "non-number minPrice"],
    ["maxPrice=abc", "non-number maxPrice"],
    ["minPrice=12.5", "decimal minPrice"],
    ["maxPrice=12.5", "decimal maxPrice"],
    ["minPrice=-1", "negative minPrice"],
    ["maxPrice=-1", "negative maxPrice"],
    ["minPrice=", "empty minPrice"],
    ["maxPrice=", "empty maxPrice"],
    ["maxPrice=9007199254740993", "maxPrice above the safe range"],
  ];
  for (const [query, label] of invalid) {
    it(`rejects ${label} with 422`, async () => {
      const res = await get(`?${query}`);
      expect(res.status).toBe(422);
      expect(res.body).toEqual({ error: { code: "validation_failed", message: expect.any(String) } });
    });
  }

  it("rejects minPrice greater than maxPrice", async () => {
    const res = await get("?minPrice=2000&maxPrice=1000");
    expect(res.status).toBe(422);
    expect(res.body).toEqual({
      error: { code: "validation_failed", message: "minPrice must not be greater than maxPrice" },
    });
  });
});
