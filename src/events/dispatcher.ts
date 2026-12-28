import type { OutboxRecord, Store } from "../storage/index.js";
import type { WebhookTransport } from "./transport.js";

export const MAX_ATTEMPTS = 5;
const BASE_BACKOFF_MS = 30_000;

export interface RunResult {
  delivered: number;
  failed: number;
  dead: number;
}

export interface DispatcherOptions {
  store: Store;
  transport: WebhookTransport;
  clock: () => Date;
}

/** Delay before the next try, after `attempts` failed tries. */
export function backoffMs(attempts: number): number {
  return BASE_BACKOFF_MS * 2 ** (attempts - 1);
}

export class Dispatcher {
  constructor(private readonly options: DispatcherOptions) {}

  /** Attempts every outbox row that is due once. */
  async runOnce(): Promise<RunResult> {
    const { store, clock } = this.options;
    const now = clock();
    const due = store
      .read()
      .outbox.filter((row) => row.status === "pending" && Date.parse(row.nextAttemptAt) <= now.getTime())
      .map((row) => row.id);

    const result: RunResult = { delivered: 0, failed: 0, dead: 0 };
    for (const id of due) {
      const row = store.read().outbox.find((r) => r.id === id);
      if (!row || row.status !== "pending") continue;
      const error = await this.attempt(row);
      store.transaction((state) => {
        const current = state.outbox.find((r) => r.id === id);
        if (!current) return;
        current.attempts += 1;
        if (error === null) {
          current.status = "delivered";
          current.deliveredAt = clock().toISOString();
          current.lastError = null;
          result.delivered += 1;
          return;
        }
        current.lastError = error;
        if (current.attempts >= MAX_ATTEMPTS) {
          current.status = "dead";
          result.dead += 1;
        } else {
          current.nextAttemptAt = new Date(clock().getTime() + backoffMs(current.attempts)).toISOString();
          result.failed += 1;
        }
      });
    }
    return result;
  }

  private async attempt(row: OutboxRecord): Promise<string | null> {
    try {
      const response = await this.options.transport(row.url, JSON.stringify(row.event));
      if (response.status >= 200 && response.status < 300) return null;
      return `status ${response.status}`;
    } catch (err) {
      return err instanceof Error ? err.message : String(err);
    }
  }
}
