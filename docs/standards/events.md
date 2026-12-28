# Event standards

## EVT-1: outbox in the same write

Every externally visible state change appends an event to the outbox in the same write (the same `Store.transaction`) as the change itself.

## EVT-2: the dispatcher delivers

Webhooks are delivered only by the dispatcher (`src/events/dispatcher.ts`), from the outbox, with retries and backoff. A handler never calls the transport inline.
