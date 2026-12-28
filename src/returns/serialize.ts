import type { ReturnLineRecord, ReturnRecord, ReturnStatus } from "../storage/index.js";

export interface ReturnView {
  id: string;
  orderId: string;
  accountId: string;
  status: ReturnStatus;
  lines: ReturnLineRecord[];
  refundCents: number;
  createdAt: string;
  decidedAt: string | null;
}

export function serializeReturn(record: ReturnRecord): ReturnView {
  return {
    id: record.id,
    orderId: record.orderId,
    accountId: record.accountId,
    status: record.status,
    lines: record.lines.map((l) => ({
      productId: l.productId,
      quantity: l.quantity,
      refundCents: l.refundCents,
    })),
    refundCents: record.refundCents,
    createdAt: record.createdAt,
    decidedAt: record.decidedAt,
  };
}
