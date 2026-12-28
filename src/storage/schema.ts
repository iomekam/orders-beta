export type Role = "customer" | "admin";

export interface ApiKeyRecord {
  key: string;
  accountId: string;
  role: Role;
  createdAt: string;
}

export interface ProductRecord {
  id: string;
  sku: string;
  name: string;
  priceCents: number;
  discontinued: boolean;
  createdAt: string;
}

export interface StockRecord {
  productId: string;
  onHand: number;
  reserved: number;
}

export interface DiscountApplication {
  code: string;
  kind: "percent" | "fixed";
  value: number;
}

export interface OrderLineRecord {
  productId: string;
  name: string;
  unitPriceCents: number;
  quantity: number;
  subtotalCents: number;
  discountCents: number;
  taxCents: number;
  totalCents: number;
}

export type OrderStatus = "pending" | "paid" | "cancelled";

export interface OrderRecord {
  id: string;
  accountId: string;
  status: OrderStatus;
  region: string;
  lines: OrderLineRecord[];
  discounts: DiscountApplication[];
  subtotalCents: number;
  discountCents: number;
  taxCents: number;
  totalCents: number;
  createdAt: string;
  updatedAt: string;
  /** Set when the order is paid; absent on orders paid before returns existed. */
  paidAt?: string;
}

export type ReturnStatus = "requested" | "approved" | "refused";

export interface ReturnLineRecord {
  productId: string;
  quantity: number;
  refundCents: number;
}

export interface ReturnRecord {
  id: string;
  orderId: string;
  accountId: string;
  status: ReturnStatus;
  lines: ReturnLineRecord[];
  refundCents: number;
  createdAt: string;
  decidedAt: string | null;
}

export interface WebhookRecord {
  id: string;
  url: string;
  createdAt: string;
}

export interface DomainEvent {
  id: string;
  type: string;
  occurredAt: string;
  data: Record<string, unknown>;
}

export type OutboxStatus = "pending" | "delivered" | "dead";

export interface OutboxRecord {
  id: string;
  url: string;
  event: DomainEvent;
  status: OutboxStatus;
  attempts: number;
  nextAttemptAt: string;
  lastError: string | null;
  createdAt: string;
  deliveredAt: string | null;
}

export interface State {
  counters: Record<string, number>;
  apiKeys: ApiKeyRecord[];
  products: ProductRecord[];
  stock: Record<string, StockRecord>;
  orders: OrderRecord[];
  returns: ReturnRecord[];
  webhooks: WebhookRecord[];
  outbox: OutboxRecord[];
}

export function emptyState(): State {
  return {
    counters: {},
    apiKeys: [],
    products: [],
    stock: {},
    orders: [],
    returns: [],
    webhooks: [],
    outbox: [],
  };
}

export function nextId(state: State, kind: string, prefix: string): string {
  const next = (state.counters[kind] ?? 0) + 1;
  state.counters[kind] = next;
  return `${prefix}_${next}`;
}

export function idNumber(id: string): number {
  const n = Number(id.slice(id.indexOf("_") + 1));
  return Number.isInteger(n) ? n : 0;
}
