import { notFound, unauthorized } from "../http/index.js";
import type { Role, Store } from "../storage/index.js";

export interface Principal {
  accountId: string;
  role: Role;
}

export function createAuthenticator(store: Store): (apiKey: string | undefined) => Principal {
  return (apiKey) => {
    if (apiKey === undefined || apiKey === "") throw unauthorized();
    const record = store.read().apiKeys.find((k) => k.key === apiKey);
    if (!record) throw unauthorized();
    return { accountId: record.accountId, role: record.role };
  };
}

/** Admin-only endpoints look like missing routes to everyone else (API-3). */
export function requireAdmin(principal: Principal): void {
  if (principal.role !== "admin") throw notFound();
}
