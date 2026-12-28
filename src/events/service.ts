import { asObject, conflict, reqString, unprocessable } from "../http/index.js";
import { nextId, type Store, type WebhookRecord } from "../storage/index.js";

export class WebhookService {
  constructor(
    private readonly store: Store,
    private readonly clock: () => Date,
  ) {}

  register(input: unknown): WebhookRecord {
    const url = reqString(asObject(input), "url", 500);
    if (!/^https?:\/\//.test(url)) throw unprocessable("validation_failed", "url must be http or https");
    return this.store.transaction((state) => {
      if (state.webhooks.some((w) => w.url === url)) {
        throw conflict("duplicate_webhook", "that url is already registered");
      }
      const webhook: WebhookRecord = {
        id: nextId(state, "webhook", "whk"),
        url,
        createdAt: this.clock().toISOString(),
      };
      state.webhooks.push(webhook);
      return webhook;
    });
  }

  list(): { items: WebhookRecord[] } {
    return { items: this.store.read().webhooks };
  }
}
