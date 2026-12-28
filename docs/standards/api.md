# API standards

## API-1: error envelope

Every error response has the body `{"error": {"code": "<machine_code>", "message": "<text>"}}`, with an HTTP status that matches the failure.

## API-2: list endpoints paginate with `limit` and `cursor`

List endpoints accept `limit` and an opaque `cursor`, and return a `nextCursor` while more items remain. Pages must be stable under inserts: an item is never repeated or skipped because something was added between two page requests. `limit` defaults to 50.

## API-3: hidden resources are 404

A resource the caller may not see returns 404, never 403.
