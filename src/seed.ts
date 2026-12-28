import { emptyState, type State } from "./storage/index.js";

const SEED_TIME = "2026-01-01T00:00:00.000Z";

const PRODUCTS: { sku: string; name: string; priceCents: number; onHand: number; discontinued?: boolean }[] = [
  { sku: "MUG-01", name: "Ceramic mug", priceCents: 1299, onHand: 100 },
  { sku: "TEE-01", name: "Logo t-shirt", priceCents: 2450, onHand: 60 },
  { sku: "CAP-01", name: "Canvas cap", priceCents: 1875, onHand: 40 },
  { sku: "PEN-01", name: "Gel pen (5 pack)", priceCents: 399, onHand: 500 },
  { sku: "BAG-00", name: "Tote bag (old design)", priceCents: 1500, onHand: 12, discontinued: true },
];

/** State used when the data file does not exist yet. */
export function seedState(): State {
  const state = emptyState();
  state.apiKeys = [
    { key: "key-alice", accountId: "acct-alice", role: "customer", createdAt: SEED_TIME },
    { key: "key-bob", accountId: "acct-bob", role: "customer", createdAt: SEED_TIME },
    { key: "key-admin", accountId: "acct-admin", role: "admin", createdAt: SEED_TIME },
  ];
  PRODUCTS.forEach((p, i) => {
    const id = `prod_${i + 1}`;
    state.products.push({
      id,
      sku: p.sku,
      name: p.name,
      priceCents: p.priceCents,
      discontinued: p.discontinued === true,
      createdAt: SEED_TIME,
    });
    state.stock[id] = { productId: id, onHand: p.onHand, reserved: 0 };
  });
  state.counters["product"] = PRODUCTS.length;
  return state;
}
