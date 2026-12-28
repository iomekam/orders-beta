import { readFileSync } from "node:fs";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { KEYS, startTestServer, type TestServer } from "./helpers.js";

const DAY_MS = 24 * 60 * 60 * 1000;

let t: TestServer;
beforeEach(async () => {
  t = await startTestServer();
});
afterEach(() => t.close());

const placeAndPay = async () => {
  const order = await t.call(KEYS.alice, "POST", "/orders", {
    region: "US",
    lines: [{ productId: "prod_2", quantity: 3 }],
  });
  expect(order.status).toBe(201);
  const paid = await t.call(KEYS.alice, "POST", `/orders/${order.body.id}/pay`);
  expect(paid.status).toBe(200);
};
const requestReturn = (quantity: number) =>
  t.call(KEYS.alice, "POST", "/orders/ord_1/returns", { lines: [{ productId: "prod_2", quantity }] });
const onHand = async () => {
  const res = await t.call(KEYS.admin, "GET", "/reports/stock");
  return res.body.items.find((i: any) => i.productId === "prod_2").onHand;
};
const reserved = () => JSON.parse(readFileSync(t.dataFile, "utf8")).stock["prod_2"].reserved;
const decide = (id: string, action: "approve" | "refuse", key: string = KEYS.admin) =>
  t.call(key, "POST", `/returns/${id}/${action}`);

describe("deciding a return (acceptance 14, 15, 17-21)", () => {
  it("14: after an approved return of the whole line, any further return is over the returnable quantity", async () => {
    await placeAndPay();
    const ret = await requestReturn(3);
    expect(ret.status).toBe(201);
    expect((await decide(ret.body.id, "approve")).status).toBe(200);
    const again = await requestReturn(1);
    expect(again.status).toBe(422);
    expect(again.body.error.code).toBe("quantity_exceeds_returnable");
  });

  it("15: after a refused return, the same quantity can be returned again", async () => {
    await placeAndPay();
    const ret = await requestReturn(3);
    expect((await decide(ret.body.id, "refuse")).status).toBe(200);
    expect((await requestReturn(3)).status).toBe(201);
  });

  it("17: approve puts the units back on hand and leaves reserved unchanged", async () => {
    await placeAndPay();
    const ret = await requestReturn(3);
    expect(ret.body.id).toBe("ret_1");
    const onHandBefore = await onHand();
    const reservedBefore = reserved();
    const res = await decide("ret_1", "approve");
    expect(res.status).toBe(200);
    expect(res.body.status).toBe("approved");
    expect(res.body.decidedAt).not.toBeNull();
    expect(await onHand()).toBe(onHandBefore + 3);
    expect(reserved()).toBe(reservedBefore);
  });

  it("18: refuse leaves on-hand unchanged", async () => {
    await placeAndPay();
    await requestReturn(3);
    const onHandBefore = await onHand();
    const res = await decide("ret_1", "refuse");
    expect(res.status).toBe(200);
    expect(res.body.status).toBe("refused");
    expect(res.body.decidedAt).not.toBeNull();
    expect(await onHand()).toBe(onHandBefore);
  });

  it("19: deciding an already decided return is 409 invalid_state and changes no stock", async () => {
    await placeAndPay();
    await requestReturn(1);
    await requestReturn(1);
    await decide("ret_1", "approve");
    await decide("ret_2", "refuse");
    const onHandBefore = await onHand();
    for (const id of ["ret_1", "ret_2"]) {
      for (const action of ["approve", "refuse"] as const) {
        const res = await decide(id, action);
        expect(res.status).toBe(409);
        expect(res.body.error.code).toBe("invalid_state");
      }
    }
    expect(await onHand()).toBe(onHandBefore);
  });

  it("20: a return requested on day 30 can be approved on day 31", async () => {
    await placeAndPay();
    t.clock.advance(30 * DAY_MS);
    expect((await requestReturn(1)).status).toBe(201);
    t.clock.advance(DAY_MS);
    const res = await decide("ret_1", "approve");
    expect(res.status).toBe(200);
    expect(res.body.status).toBe("approved");
  });

  it("21: a customer cannot decide a return, and an unknown return is 404", async () => {
    await placeAndPay();
    await requestReturn(1);
    for (const action of ["approve", "refuse"] as const) {
      const res = await decide("ret_1", action, KEYS.alice);
      expect(res.status).toBe(404);
    }
    const stillRequested = await t.call(KEYS.admin, "GET", "/returns/ret_1");
    expect(stillRequested.body.status).toBe("requested");
    for (const action of ["approve", "refuse"] as const) {
      const res = await decide("ret_99", action);
      expect(res.status).toBe(404);
    }
  });
});
