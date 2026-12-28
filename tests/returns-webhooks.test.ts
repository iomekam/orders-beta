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
