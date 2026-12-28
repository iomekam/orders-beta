import { readFileSync } from "node:fs";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { KEYS, startTestServer, type TestServer } from "./helpers.js";

let t: TestServer;
let deliveries: { url: string; body: any }[];

beforeEach(async () => {
  deliveries = [];
  t = await startTestServer({
    transport: async (url, body) => {
      deliveries.push({ url, body: JSON.parse(body) });
      return { status: 200 };
    },
  });
  await t.call(KEYS.admin, "POST", "/webhooks", { url: "https://hooks.test/returns" });
});
afterEach(() => t.close());

describe("return webhooks (acceptance 27, EVT-1, EVT-2)", () => {
  it("queues order.return_requested in the outbox and delivers it only when the dispatcher runs", async () => {
    await t.call(KEYS.alice, "POST", "/orders", { region: "US", lines: [{ productId: "prod_2", quantity: 3 }] });
    await t.call(KEYS.alice, "POST", "/orders/ord_1/pay");
    await t.dispatcher.runOnce();
    deliveries.length = 0;

    const res = await t.call(KEYS.alice, "POST", "/orders/ord_1/returns", {
      lines: [{ productId: "prod_2", quantity: 3 }],
    });
    expect(res.status).toBe(201);
    expect(deliveries).toEqual([]);
    const outbox = JSON.parse(readFileSync(t.dataFile, "utf8")).outbox;
    expect(outbox.filter((o: any) => o.event.type === "order.return_requested")).toHaveLength(1);

    await t.dispatcher.runOnce();
    expect(deliveries).toHaveLength(1);
    expect(deliveries[0]?.body.type).toBe("order.return_requested");
    expect(deliveries[0]?.body.data).toMatchObject({
      returnId: res.body.id,
      orderId: "ord_1",
      accountId: "acct-alice",
      refundCents: 7865,
    });
  });
});

describe("return decision webhooks (acceptance 28, 29)", () => {
  const placeAndPay = async () => {
    await t.call(KEYS.alice, "POST", "/orders", { region: "US", lines: [{ productId: "prod_2", quantity: 3 }] });
    await t.call(KEYS.alice, "POST", "/orders/ord_1/pay");
    await t.dispatcher.runOnce();
    deliveries.length = 0;
  };
  const returnEvents = () =>
    (JSON.parse(readFileSync(t.dataFile, "utf8")).outbox as any[]).filter((o) =>
      String(o.event.type).startsWith("order.return_"),
    );

  it("28: approving delivers order.return_approved and refusing delivers order.return_refused", async () => {
    await placeAndPay();
    const first = await t.call(KEYS.alice, "POST", "/orders/ord_1/returns", {
      lines: [{ productId: "prod_2", quantity: 2 }],
    });
    const second = await t.call(KEYS.alice, "POST", "/orders/ord_1/returns", {
      lines: [{ productId: "prod_2", quantity: 1 }],
    });
    await t.dispatcher.runOnce();
    deliveries.length = 0;

    expect((await t.call(KEYS.admin, "POST", `/returns/${first.body.id}/approve`)).status).toBe(200);
    expect((await t.call(KEYS.admin, "POST", `/returns/${second.body.id}/refuse`)).status).toBe(200);
    expect(deliveries).toEqual([]);
    await t.dispatcher.runOnce();

    const approved = deliveries.find((d) => d.body.type === "order.return_approved");
    const refused = deliveries.find((d) => d.body.type === "order.return_refused");
    expect(deliveries).toHaveLength(2);
    expect(approved?.body.data).toMatchObject({
      returnId: first.body.id,
      orderId: "ord_1",
      accountId: "acct-alice",
      refundCents: 5243,
    });
    expect(refused?.body.data).toMatchObject({
      returnId: second.body.id,
      orderId: "ord_1",
      accountId: "acct-alice",
      refundCents: 2622,
    });
  });

  it("29: rejected requests and rejected decisions queue no event", async () => {
    await placeAndPay();
    // rejected request: unknown order (404), not the owner (404), bad body (422)
    expect((await t.call(KEYS.alice, "POST", "/orders/ord_99/returns", { lines: [{ productId: "prod_2", quantity: 1 }] })).status).toBe(404);
    expect((await t.call(KEYS.bob, "POST", "/orders/ord_1/returns", { lines: [{ productId: "prod_2", quantity: 1 }] })).status).toBe(404);
    expect((await t.call(KEYS.alice, "POST", "/orders/ord_1/returns", { lines: [] })).status).toBe(422);
    // rejected request: over the returnable quantity (422)
    expect((await t.call(KEYS.alice, "POST", "/orders/ord_1/returns", { lines: [{ productId: "prod_2", quantity: 4 }] })).status).toBe(422);
    // rejected request: pending order (409)
    await t.call(KEYS.alice, "POST", "/orders", { region: "US", lines: [{ productId: "prod_2", quantity: 1 }] });
    expect((await t.call(KEYS.alice, "POST", "/orders/ord_2/returns", { lines: [{ productId: "prod_2", quantity: 1 }] })).status).toBe(409);
    expect(returnEvents()).toEqual([]);

    // rejected decisions: unknown (404), customer (404), already decided (409)
    const ret = await t.call(KEYS.alice, "POST", "/orders/ord_1/returns", { lines: [{ productId: "prod_2", quantity: 1 }] });
    expect(ret.status).toBe(201);
    const before = returnEvents().length;
    expect(before).toBe(1);
    expect((await t.call(KEYS.admin, "POST", "/returns/ret_99/approve")).status).toBe(404);
    expect((await t.call(KEYS.alice, "POST", `/returns/${ret.body.id}/approve`)).status).toBe(404);
    expect((await t.call(KEYS.alice, "POST", `/returns/${ret.body.id}/refuse`)).status).toBe(404);
    expect((await t.call(KEYS.admin, "POST", `/returns/${ret.body.id}/approve`)).status).toBe(200);
    expect(returnEvents()).toHaveLength(2);
    expect((await t.call(KEYS.admin, "POST", `/returns/${ret.body.id}/approve`)).status).toBe(409);
    expect((await t.call(KEYS.admin, "POST", `/returns/${ret.body.id}/refuse`)).status).toBe(409);
    expect(returnEvents()).toHaveLength(2);
  });
});
