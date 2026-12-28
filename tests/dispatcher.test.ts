import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { appendEvent, backoffMs, Dispatcher, MAX_ATTEMPTS } from "../src/events/index.js";
import { Store } from "../src/storage/index.js";
import { fakeClock } from "./helpers.js";

let dir: string;
let store: Store;
const clock = fakeClock();

beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), "orders-events-"));
  store = new Store(join(dir, "s.json"));
  store.transaction((s) => {
    s.webhooks.push({ id: "whk_1", url: "https://hooks.test/a", createdAt: clock().toISOString() });
    appendEvent(s, { type: "order.created", data: { orderId: "ord_1" } }, clock());
  });
});
afterEach(() => rmSync(dir, { recursive: true, force: true }));

describe("appendEvent", () => {
  it("queues one outbox row per webhook", () => {
    const rows = store.read().outbox;
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ url: "https://hooks.test/a", status: "pending", attempts: 0 });
  });
});

describe("Dispatcher", () => {
  it("delivers due rows and marks them delivered", async () => {
    const calls: { url: string; body: string }[] = [];
    const dispatcher = new Dispatcher({
      store,
      clock,
      transport: async (url, body) => {
        calls.push({ url, body });
        return { status: 200 };
      },
    });
    const result = await dispatcher.runOnce();
    expect(result).toEqual({ delivered: 1, failed: 0, dead: 0 });
    expect(JSON.parse(calls[0]?.body ?? "{}")).toMatchObject({ type: "order.created" });
    expect(store.read().outbox[0]?.status).toBe("delivered");
  });

  it("retries a failed delivery only after the backoff has passed", async () => {
    let status = 500;
    const dispatcher = new Dispatcher({ store, clock, transport: async () => ({ status }) });
    expect((await dispatcher.runOnce()).failed).toBe(1);
    expect((await dispatcher.runOnce()).failed).toBe(0);
    status = 200;
    clock.advance(backoffMs(1));
    expect((await dispatcher.runOnce()).delivered).toBe(1);
  });

  it("treats a thrown transport error as a failure", async () => {
    const dispatcher = new Dispatcher({
      store,
      clock,
      transport: async () => {
        throw new Error("connection refused");
      },
    });
    await dispatcher.runOnce();
    expect(store.read().outbox[0]).toMatchObject({ attempts: 1, lastError: "connection refused" });
  });

  it("gives up after the maximum number of attempts", async () => {
    const dispatcher = new Dispatcher({ store, clock, transport: async () => ({ status: 503 }) });
    for (let i = 0; i < MAX_ATTEMPTS; i++) {
      await dispatcher.runOnce();
      clock.advance(backoffMs(i + 1));
    }
    expect(store.read().outbox[0]).toMatchObject({ status: "dead", attempts: MAX_ATTEMPTS });
  });

  it("doubles the backoff on each attempt", () => {
    expect(backoffMs(2)).toBe(backoffMs(1) * 2);
    expect(backoffMs(3)).toBe(backoffMs(1) * 4);
  });
});
