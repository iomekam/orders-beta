import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { KEYS, startTestServer, type TestServer } from "./helpers.js";

let t: TestServer;
beforeEach(async () => {
  t = await startTestServer();
});
afterEach(() => t.close());

const expectEnvelope = (res: { status: number; body: any }, status: number, code: string) => {
  expect(res.status).toBe(status);
  expect(Object.keys(res.body)).toEqual(["error"]);
  expect(typeof res.body.error.code).toBe("string");
  expect(typeof res.body.error.message).toBe("string");
  expect(res.body.error.code).toBe(code);
};

const paidOrder = async () => {
  await t.call(KEYS.alice, "POST", "/orders", { region: "US", lines: [{ productId: "prod_2", quantity: 3 }] });
  await t.call(KEYS.alice, "POST", "/orders/ord_1/pay");
};
const oneLine = (quantity: number) => ({ lines: [{ productId: "prod_2", quantity }] });

describe("error envelope of the return endpoints (acceptance 36, API-1)", () => {
  it("POST /orders/:id/returns", async () => {
    expectEnvelope(await t.call(KEYS.alice, "POST", "/orders/ord_9/returns", oneLine(1)), 404, "not_found");
    await t.call(KEYS.alice, "POST", "/orders", { region: "US", lines: [{ productId: "prod_2", quantity: 3 }] });
    expectEnvelope(await t.call(KEYS.alice, "POST", "/orders/ord_1/returns", oneLine(1)), 409, "invalid_state");
    await t.call(KEYS.alice, "POST", "/orders/ord_1/pay");
    expectEnvelope(await t.call(KEYS.bob, "POST", "/orders/ord_1/returns", oneLine(1)), 404, "not_found");
    expectEnvelope(await t.call(KEYS.alice, "POST", "/orders/ord_1/returns", { lines: [] }), 422, "validation_failed");
    expectEnvelope(await t.call(KEYS.alice, "POST", "/orders/ord_1/returns", oneLine(4)), 422, "quantity_exceeds_returnable");
    t.clock.advance(31 * 24 * 60 * 60 * 1000);
    expectEnvelope(await t.call(KEYS.alice, "POST", "/orders/ord_1/returns", oneLine(1)), 422, "return_window_closed");
  });

  it("GET /returns and GET /returns/:id", async () => {
    await paidOrder();
    await t.call(KEYS.alice, "POST", "/orders/ord_1/returns", oneLine(1));
    expectEnvelope(await t.call(KEYS.alice, "GET", "/returns?limit=0"), 422, "validation_failed");
    expectEnvelope(await t.call(KEYS.alice, "GET", "/returns?cursor=garbage"), 422, "validation_failed");
    expectEnvelope(await t.call(KEYS.alice, "GET", "/returns/ret_9"), 404, "not_found");
    expectEnvelope(await t.call(KEYS.bob, "GET", "/returns/ret_1"), 404, "not_found");
  });

  it("POST /returns/:id/approve and /refuse", async () => {
    await paidOrder();
    await t.call(KEYS.alice, "POST", "/orders/ord_1/returns", oneLine(1));
    for (const action of ["approve", "refuse"]) {
      expectEnvelope(await t.call(KEYS.alice, "POST", `/returns/ret_1/${action}`), 404, "not_found");
      expectEnvelope(await t.call(KEYS.admin, "POST", `/returns/ret_9/${action}`), 404, "not_found");
    }
    expect((await t.call(KEYS.admin, "POST", "/returns/ret_1/approve")).status).toBe(200);
    for (const action of ["approve", "refuse"]) {
      expectEnvelope(await t.call(KEYS.admin, "POST", `/returns/ret_1/${action}`), 409, "invalid_state");
    }
  });

  it("GET /reports/returns", async () => {
    expectEnvelope(await t.call(KEYS.alice, "GET", "/reports/returns"), 404, "not_found");
  });
});
