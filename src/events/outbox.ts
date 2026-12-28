import { nextId, type DomainEvent, type State } from "../storage/index.js";

export interface NewEvent {
  type: string;
  data: Record<string, unknown>;
}

/**
 * Records a domain event and queues one delivery per registered webhook. It
 * only touches the state it is given, so the rows are written by whichever
 * transaction made the change.
 */
export function appendEvent(state: State, event: NewEvent, now: Date): DomainEvent {
  const domainEvent: DomainEvent = {
    id: nextId(state, "event", "evt"),
    type: event.type,
    occurredAt: now.toISOString(),
    data: event.data,
  };
  for (const webhook of state.webhooks) {
    state.outbox.push({
      id: nextId(state, "outbox", "obx"),
      url: webhook.url,
      event: domainEvent,
      status: "pending",
      attempts: 0,
      nextAttemptAt: domainEvent.occurredAt,
      lastError: null,
      createdAt: domainEvent.occurredAt,
      deliveredAt: null,
    });
  }
  return domainEvent;
}
