import { appendEvent } from "../events/index.js";
import { notFound, conflict, parseLimit, parseOffset, unprocessable } from "../http/index.js";
import { findProduct } from "../catalog/index.js";
import { consumeStock, releaseStock, reserveStock } from "../inventory/index.js";
import { priceOrder, resolveDiscounts } from "../pricing/index.js";
import { nextId, type OrderRecord, type State, type Store } from "../storage/index.js";
import type { Principal } from "../auth/index.js";
import {
  serializeOrder,
  serializeOrderSummary,
  type OrderSummaryView,
  type OrderView,
} from "./serialize.js";
import { parseCreateOrder, parseStatusFilter } from "./validate.js";

export interface OrderListPage {
  items: OrderSummaryView[];
  total: number;
  limit: number;
  offset: number;
}

export class OrderService {
  constructor(
    private readonly store: Store,
    private readonly clock: () => Date,
  ) {}

  create(principal: Principal, body: unknown): OrderView {
    const input = parseCreateOrder(body);
    const discounts = resolveDiscounts(input.discountCodes);
    return this.store.transaction((state) => {
      const pricingLines = input.lines.map((line) => {
        const product = findProduct(state, line.productId);
        if (!product) throw unprocessable("unknown_product", `no such product ${line.productId}`);
        if (product.discontinued) {
          throw unprocessable("product_unavailable", `${product.name} is no longer sold`);
        }
        return {
          productId: product.id,
          name: product.name,
          unitPriceCents: product.priceCents,
          quantity: line.quantity,
        };
      });
      const priced = priceOrder(pricingLines, input.region, discounts);
      reserveStock(state, input.lines);

      const now = this.clock().toISOString();
      const order: OrderRecord = {
        id: nextId(state, "order", "ord"),
        accountId: principal.accountId,
        status: "pending",
        region: input.region,
        lines: priced.lines,
        discounts,
        subtotalCents: priced.subtotalCents,
        discountCents: priced.discountCents,
        taxCents: priced.taxCents,
        totalCents: priced.totalCents,
        createdAt: now,
        updatedAt: now,
      };
      state.orders.push(order);
      appendEvent(
        state,
        {
          type: "order.created",
          data: { orderId: order.id, accountId: order.accountId, totalCents: order.totalCents },
        },
        this.clock(),
      );
      return serializeOrder(order);
    });
  }

  list(principal: Principal, query: URLSearchParams): OrderListPage {
    const limit = parseLimit(query);
    const offset = parseOffset(query);
    const orders = this.store.read().orders;
    const status = parseStatusFilter(query);
    const mine = orders.filter(
      (o) => o.accountId === principal.accountId && (status === undefined || o.status === status),
    );
    const unique = mine.filter((o, i) => mine.findIndex((other) => other.id === o.id) === i);
    unique.sort((a, b) => (a.createdAt === b.createdAt ? 0 : a.createdAt < b.createdAt ? 1 : -1));
    return {
      items: unique.slice(offset, offset + limit).map(serializeOrderSummary),
      total: unique.length,
      limit,
      offset,
    };
  }

  get(principal: Principal, id: string): OrderView {
    return serializeOrder(this.findOwned(this.store.read(), principal, id));
  }

  pay(principal: Principal, id: string): OrderView {
    return this.store.transaction((state) => {
      const order = this.findOwned(state, principal, id);
      if (order.status !== "pending") {
        throw conflict("invalid_state", `a ${order.status} order cannot be paid`);
      }
      consumeStock(
        state,
        order.lines.map((l) => ({ productId: l.productId, quantity: l.quantity })),
      );
      order.status = "paid";
      const paidAt = this.clock().toISOString();
      order.updatedAt = paidAt;
      order.paidAt = paidAt;
      appendEvent(
        state,
        { type: "order.paid", data: { orderId: order.id, totalCents: order.totalCents } },
        this.clock(),
      );
      return serializeOrder(order);
    });
  }

  cancel(principal: Principal, id: string): OrderView {
    return this.store.transaction((state) => {
      const order = this.findOwned(state, principal, id);
      if (order.status !== "pending") {
        throw conflict("invalid_state", `a ${order.status} order cannot be cancelled`);
      }
      releaseStock(
        state,
        order.lines.map((l) => ({ productId: l.productId, quantity: l.quantity })),
      );
      order.status = "cancelled";
      order.updatedAt = this.clock().toISOString();
      appendEvent(
        state,
        { type: "order.cancelled", data: { orderId: order.id, accountId: order.accountId } },
        this.clock(),
      );
      return serializeOrder(order);
    });
  }

  private findOwned(state: State, principal: Principal, id: string): OrderRecord {
    const order = state.orders.find((o) => o.id === id);
    if (!order || order.accountId !== principal.accountId) throw notFound("order not found");
    return order;
  }
}
