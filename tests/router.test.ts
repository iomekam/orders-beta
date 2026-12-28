import { describe, expect, it } from "vitest";
import { Router, decodeCursor, encodeCursor, parseLimit } from "../src/http/index.js";

describe("Router", () => {
  const router = new Router<null>();
  const handler = () => ({ status: 200 });
  router.get("/things", handler);
  router.get("/things/:id", handler);
  router.post("/things/:id/go", handler);

  it("matches static and parameterised paths", () => {
    expect(router.match("GET", "/things")?.params).toEqual({});
    expect(router.match("GET", "/things/42")?.params).toEqual({ id: "42" });
    expect(router.match("POST", "/things/7/go")?.params).toEqual({ id: "7" });
  });

  it("does not match the wrong method or path", () => {
    expect(router.match("POST", "/things")).toBeUndefined();
    expect(router.match("GET", "/other")).toBeUndefined();
    expect(router.match("GET", "/things/1/go")).toBeUndefined();
  });
});

describe("pagination helpers", () => {
  it("defaults the limit to 50", () => {
    expect(parseLimit(new URLSearchParams())).toBe(50);
  });

  it("rejects a bad limit", () => {
    expect(() => parseLimit(new URLSearchParams("limit=0"))).toThrow();
    expect(() => parseLimit(new URLSearchParams("limit=abc"))).toThrow();
  });

  it("round-trips a cursor and rejects garbage", () => {
    expect(decodeCursor(encodeCursor(12))).toBe(12);
    expect(decodeCursor(null)).toBe(0);
    expect(() => decodeCursor("%%%")).toThrow();
  });
});
