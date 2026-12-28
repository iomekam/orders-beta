import { mkdtempSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { emptyState, nextId, Store, type State } from "../src/storage/index.js";

let dir: string;
beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), "orders-store-"));
});
afterEach(() => rmSync(dir, { recursive: true, force: true }));

describe("Store", () => {
  it("returns the initial state when the file is missing", () => {
    const store = new Store(join(dir, "s.json"));
    expect(store.read()).toEqual(emptyState());
  });

  it("defaults returns to [] for a file written before returns existed", () => {
    const file = join(dir, "old.json");
    const old: Partial<State> = { ...emptyState(), counters: { order: 4 } };
    delete old.returns;
    writeFileSync(file, JSON.stringify(old));
    const state = new Store(file).read();
    expect(state.returns).toEqual([]);
    expect(state.counters).toEqual({ order: 4 });
  });

  it("persists a transaction", () => {
    const file = join(dir, "s.json");
    new Store(file).transaction((s) => nextId(s, "order", "ord"));
    expect(new Store(file).read().counters["order"]).toBe(1);
  });

  it("writes nothing when the transaction throws", () => {
    const file = join(dir, "s.json");
    const store = new Store(file);
    store.transaction((s) => nextId(s, "order", "ord"));
    expect(() =>
      store.transaction((s) => {
        nextId(s, "order", "ord");
        throw new Error("boom");
      }),
    ).toThrow("boom");
    expect(store.read().counters["order"]).toBe(1);
  });

  it("leaves no temp file behind", () => {
    const store = new Store(join(dir, "s.json"));
    store.transaction((s) => nextId(s, "order", "ord"));
    expect(readdirSync(dir)).toEqual(["s.json"]);
  });
});
