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

describe("reading returns (acceptance 22-25)", () => {
  const order = async (productId: string, quantity: number, key: string = KEYS.alice) => {
    const res = await t.call(key, "POST", "/orders", { region: "US", lines: [{ productId, quantity }] });
    expect(res.status).toBe(201);
    expect((await t.call(key, "POST", `/orders/${res.body.id}/pay`)).status).toBe(200);
    return res.body.id as string;
  };
  const ret = async (orderId: string, productId: string, quantity: number, key: string = KEYS.alice) => {
    const res = await t.call(key, "POST", `/orders/${orderId}/returns`, { lines: [{ productId, quantity }] });
    expect(res.status).toBe(201);
    return res.body;
  };

  it("22: get by owner and admin is 200, by another customer 404", async () => {
    const id = await order("prod_2", 3);
    await ret(id, "prod_2", 1);
    expect((await t.call(KEYS.alice, "GET", "/returns/ret_1")).status).toBe(200);
    expect((await t.call(KEYS.admin, "GET", "/returns/ret_1")).status).toBe(200);
    expect((await t.call(KEYS.bob, "GET", "/returns/ret_1")).status).toBe(404);
  });

  it("23: lists are per customer, admin sees everyone's", async () => {
    await ret(await order("prod_2", 1), "prod_2", 1);
    await ret(await order("prod_2", 1, KEYS.bob), "prod_2", 1, KEYS.bob);
    const alice = await t.call(KEYS.alice, "GET", "/returns");
    expect(alice.body.items.map((r: any) => r.accountId)).toEqual(["acct-alice"]);
    const bob = await t.call(KEYS.bob, "GET", "/returns");
    expect(bob.body.items.map((r: any) => r.accountId)).toEqual(["acct-bob"]);
    const admin = await t.call(KEYS.admin, "GET", "/returns");
    expect(admin.body.items.map((r: any) => r.accountId)).toEqual(["acct-alice", "acct-bob"]);
  });

  it("24: 60 returns page as 50 then 10 with no duplicates or gaps", async () => {
    const id = await order("prod_4", 60);
    for (let i = 0; i < 60; i++) await ret(id, "prod_4", 1);
    const p1 = await t.call(KEYS.alice, "GET", "/returns");
    expect(p1.status).toBe(200);
    expect(p1.body.items).toHaveLength(50);
    expect(p1.body.nextCursor).not.toBeNull();
    const p2 = await t.call(KEYS.alice, "GET", `/returns?cursor=${encodeURIComponent(p1.body.nextCursor)}`);
    expect(p2.body.items).toHaveLength(10);
    expect(p2.body.nextCursor).toBeNull();
    const ids = [...p1.body.items, ...p2.body.items].map((r: any) => r.id);
    expect(new Set(ids).size).toBe(60);
    expect(ids).toEqual(Array.from({ length: 60 }, (_, i) => `ret_${i + 1}`));
  });

  it("25: a return created between pages shows up later and nothing repeats", async () => {
    const id = await order("prod_4", 5);
    for (let i = 0; i < 4; i++) await ret(id, "prod_4", 1);
    const p1 = await t.call(KEYS.alice, "GET", "/returns?limit=3");
    expect(p1.body.items).toHaveLength(3);
    await ret(id, "prod_4", 1);
    const p2 = await t.call(KEYS.alice, "GET", `/returns?limit=3&cursor=${encodeURIComponent(p1.body.nextCursor)}`);
    const first = p1.body.items.map((r: any) => r.id);
    const second = p2.body.items.map((r: any) => r.id);
    expect(second).toEqual(["ret_4", "ret_5"]);
    expect(second.some((x: string) => first.includes(x))).toBe(false);
    expect(p2.body.nextCursor).toBeNull();
  });
});
