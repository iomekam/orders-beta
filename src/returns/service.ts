import type { Principal } from "../auth/index.js";
import { appendEvent } from "../events/index.js";
import {
  conflict,
  decodeCursor,
  encodeCursor,
  notFound,
  parseLimit,
  unprocessable,
} from "../http/index.js";
import {
  idNumber,
  nextId,
  type ReturnLineRecord,
  type ReturnRecord,
  type Store,
} from "../storage/index.js";
import { restockStock } from "../inventory/index.js";
import { lineRefundCents } from "./refund.js";
import { buildReturnsReport, type ReturnsReportRow } from "./report.js";
import { serializeReturn, type ReturnView } from "./serialize.js";
import { parseReturnRequest } from "./validate.js";

const RETURN_WINDOW_MS = 30 * 86_400_000;

export interface ReturnPage {
  items: ReturnView[];
  nextCursor: string | null;
}

export class ReturnService {
  constructor(
    private readonly store: Store,
    private readonly clock: () => Date,
  ) {}

  /** Checks run in the plan's order (P2); one transaction with the event (EVT-1). */
  request(principal: Principal, orderId: string, body: unknown): ReturnView {
    return this.store.transaction((state) => {
      const order = state.orders.find((o) => o.id === orderId);
      if (!order || order.accountId !== principal.accountId) throw notFound("order not found");
      const input = parseReturnRequest(body);
      if (order.status !== "paid") {
        throw conflict("invalid_state", `a ${order.status} order cannot be returned`);
      }
      const now = this.clock();
      if (!order.paidAt || now.getTime() - Date.parse(order.paidAt) > RETURN_WINDOW_MS) {
        throw unprocessable("return_window_closed", "the 30-day return window has closed");
      }
      const lines = input.lines.map((req) => {
        const line = order.lines.find((l) => l.productId === req.productId);
        if (!line) throw unprocessable("validation_failed", `product ${req.productId} is not on the order`);
        return { req, line };
      });
      const prior = state.returns.filter((r) => r.orderId === order.id && r.status !== "refused");
      const records: ReturnLineRecord[] = lines.map(({ req, line }) => {
        const mine = prior.flatMap((r) => r.lines).filter((l) => l.productId === req.productId);
        const units = mine.reduce((n, l) => n + l.quantity, 0);
        const refunded = mine.reduce((n, l) => n + l.refundCents, 0);
        if (units + req.quantity > line.quantity) {
          throw unprocessable(
            "quantity_exceeds_returnable",
            `only ${line.quantity - units} of ${req.productId} can still be returned`,
          );
        }
        return {
          productId: req.productId,
          quantity: req.quantity,
          refundCents: lineRefundCents(line, req.quantity, units, refunded),
        };
      });
      const record: ReturnRecord = {
        id: nextId(state, "return", "ret"),
        orderId: order.id,
        accountId: order.accountId,
        status: "requested",
        lines: records,
        refundCents: records.reduce((n, l) => n + l.refundCents, 0),
        createdAt: now.toISOString(),
        decidedAt: null,
      };
      state.returns.push(record);
      appendEvent(
        state,
        {
          type: "order.return_requested",
          data: {
            returnId: record.id,
            orderId: record.orderId,
            accountId: record.accountId,
            refundCents: record.refundCents,
          },
        },
        now,
      );
      return serializeReturn(record);
    });
  }

  approve(id: string): ReturnView {
    return this.decide(id, "approved", "order.return_approved");
  }

  refuse(id: string): ReturnView {
    return this.decide(id, "refused", "order.return_refused");
  }

  /** One transaction: status, stock (approve only) and event together (EVT-1). No window check (q3=a). */
  private decide(
    id: string,
    status: "approved" | "refused",
    type: "order.return_approved" | "order.return_refused",
  ): ReturnView {
    return this.store.transaction((state) => {
      const record = state.returns.find((r) => r.id === id);
      if (!record) throw notFound("return not found");
      if (record.status !== "requested") {
        throw conflict("invalid_state", `a ${record.status} return cannot be decided`);
      }
      const now = this.clock();
      record.status = status;
      record.decidedAt = now.toISOString();
      if (status === "approved") restockStock(state, record.lines);
      appendEvent(
        state,
        {
          type,
          data: {
            returnId: record.id,
            orderId: record.orderId,
            accountId: record.accountId,
            refundCents: record.refundCents,
          },
        },
        now,
      );
      return serializeReturn(record);
    });
  }

  get(principal: Principal, id: string): ReturnView {
    const record = this.store.read().returns.find((r) => r.id === id);
    if (!record || !this.canSee(principal, record)) throw notFound("return not found");
    return serializeReturn(record);
  }

  /** API-2: id-keyed cursor, oldest first. */
  list(principal: Principal, query: URLSearchParams): ReturnPage {
    const limit = parseLimit(query);
    const after = decodeCursor(query.get("cursor"));
    const visible = this.store
      .read()
      .returns.filter((r) => idNumber(r.id) > after && this.canSee(principal, r))
      .sort((a, b) => idNumber(a.id) - idNumber(b.id));
    const page = visible.slice(0, limit);
    const last = page[page.length - 1];
    const hasMore = visible.length > page.length;
    return {
      items: page.map(serializeReturn),
      nextCursor: hasMore && last ? encodeCursor(idNumber(last.id)) : null,
    };
  }

  report(): { items: ReturnsReportRow[] } {
    return { items: buildReturnsReport(this.store.read()) };
  }

  private canSee(principal: Principal, record: ReturnRecord): boolean {
    return principal.role === "admin" || record.accountId === principal.accountId;
  }
}
