import type { Principal } from "../auth/index.js";
import { decodeCursor, encodeCursor, notFound, parseLimit } from "../http/index.js";
import { idNumber, type ReturnRecord, type Store } from "../storage/index.js";
import { serializeReturn, type ReturnView } from "./serialize.js";

export interface ReturnPage {
  items: ReturnView[];
  nextCursor: string | null;
}

export class ReturnService {
  constructor(
    private readonly store: Store,
    private readonly clock: () => Date,
  ) {}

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

  private canSee(principal: Principal, record: ReturnRecord): boolean {
    return principal.role === "admin" || record.accountId === principal.accountId;
  }
}
