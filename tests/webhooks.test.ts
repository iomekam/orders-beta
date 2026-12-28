import { readFileSync } from "node:fs";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { backoffMs } from "../src/events/index.js";
import { KEYS, startTestServer, type TestServer } from "./helpers.js";

let t: TestServer;
let deliveries: { url: string; body: any }[];
let failing: boolean;

beforeEach(async () => {
  deliveries = [];
  failing = false;
  t = await startTestServer({
    transport: async (url, body) => {
      deliveries.push({ url, body: JSON.parse(body) });
      return { status: failing ? 500 : 200 };
    },
  });
  await t.call(KEYS.admin, "POST", "/webhooks", { url: "https://hooks.test/orders" });
});
afterEach(() => t.close());

const place = () =>
  t.call(KEYS.alice, "POST", "/orders", { region: "EU", lines: [{ productId: "prod_4", quantity: 2 }] });

describe("webhooks", () => {
  it("registers webhook urls for admins only", async () => {
    const denied = await t.call(KEYS.alice, "POST", "/webhooks", { url: "https://x.test" });
    expect(denied.status).toBe(404);
    const bad = await t.call(KEYS.admin, "POST", "/webhooks", { url: "ftp://x.test" });
    expect(bad.status).toBe(422);
    const dup = await t.call(KEYS.admin, "POST", "/webhooks", { url: "https://hooks.test/orders" });
    expect(dup.status).toBe(409);
    const list = await t.call(KEYS.admin, "GET", "/webhooks");
    expect(list.body.items).toHaveLength(1);
  });

  it("queues order.created in the outbox and delivers it only when the dispatcher runs", async () => {
    await place();
    expect(deliveries).toEqual([]);
    const outbox = JSON.parse(readFileSync(t.dataFile, "utf8")).outbox;
    expect(outbox).toHaveLength(1);
    expect(outbox[0].event.type).toBe("order.created");
    await t.dispatcher.runOnce();
    expect(deliveries).toHaveLength(1);
    expect(deliveries[0]?.body).toMatchObject({ type: "order.created", data: { orderId: "ord_1" } });
  });

  it("emits order.paid and order.cancelled", async () => {
    await place();
    await t.call(KEYS.alice, "POST", "/orders/ord_1/pay");
    await place();
    await t.call(KEYS.alice, "POST", "/orders/ord_2/cancel");
    await t.dispatcher.runOnce();
    expect(deliveries.map((d) => d.body.type)).toEqual([
      "order.created",
      "order.paid",
      "order.created",
      "order.cancelled",
    ]);
  });

  it("does not queue an event for a failed request", async () => {
    await t.call(KEYS.alice, "POST", "/orders", { region: "EU", lines: [{ productId: "prod_5", quantity: 1 }] });
    await t.dispatcher.runOnce();
    expect(deliveries).toEqual([]);
  });

  it("retries after a failure once the backoff has elapsed", async () => {
    await place();
    failing = true;
    await t.dispatcher.runOnce();
    expect(deliveries).toHaveLength(1);
    failing = false;
    await t.dispatcher.runOnce();
    expect(deliveries).toHaveLength(1);
    t.clock.advance(backoffMs(1));
    await t.dispatcher.runOnce();
    expect(deliveries).toHaveLength(2);
    await t.dispatcher.runOnce();
    expect(deliveries).toHaveLength(2);
  });
});
