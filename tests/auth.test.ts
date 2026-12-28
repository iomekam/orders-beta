import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { KEYS, startTestServer, type TestServer } from "./helpers.js";

let t: TestServer;
beforeAll(async () => {
  t = await startTestServer();
});
afterAll(() => t.close());

describe("authentication", () => {
  it("serves /health without a key", async () => {
    const res = await t.call(undefined, "GET", "/health");
    expect(res).toEqual({ status: 200, body: { status: "ok" } });
  });

  it("rejects a missing key", async () => {
    const res = await t.call(undefined, "GET", "/products");
    expect(res.status).toBe(401);
    expect(res.body).toEqual({ error: { code: "unauthorized", message: expect.any(String) } });
  });

  it("rejects an unknown key", async () => {
    const res = await t.call("nope", "GET", "/products");
    expect(res.status).toBe(401);
  });

  it("accepts a valid key", async () => {
    const res = await t.call(KEYS.bob, "GET", "/products");
    expect(res.status).toBe(200);
  });

  it("answers unknown routes with a 404 envelope", async () => {
    const res = await t.call(KEYS.bob, "GET", "/nope");
    expect(res.status).toBe(404);
    expect(res.body.error.code).toBe("not_found");
  });

  it("rejects malformed JSON with a 400 envelope", async () => {
    const res = await fetch(`${t.baseUrl}/orders`, {
      method: "POST",
      headers: { "x-api-key": KEYS.alice, "content-type": "application/json" },
      body: "{oops",
    });
    expect(res.status).toBe(400);
    expect(((await res.json()) as { error: { code: string } }).error.code).toBe("invalid_json");
  });
});

describe("GET /me", () => {
  it("returns the caller's account and role", async () => {
    const res = await t.call(KEYS.admin, "GET", "/me");
    expect(res.body).toEqual({ accountId: "acct-admin", role: "admin" });
  });
});
