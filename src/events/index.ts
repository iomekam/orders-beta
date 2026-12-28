import { Dispatcher } from "./dispatcher.js";
import type { DispatcherOptions } from "./dispatcher.js";

export { appendEvent } from "./outbox.js";
export type { NewEvent } from "./outbox.js";
export { Dispatcher, MAX_ATTEMPTS, backoffMs } from "./dispatcher.js";
export type { DispatcherOptions, RunResult } from "./dispatcher.js";
export { fetchTransport } from "./transport.js";
export type { WebhookTransport } from "./transport.js";
export { WebhookService } from "./service.js";
export { registerWebhookRoutes } from "./routes.js";

export function createDispatcher(options: DispatcherOptions): Dispatcher {
  return new Dispatcher(options);
}
