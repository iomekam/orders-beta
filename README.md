# orders-api

A small order-management HTTP API on `node:http`. State lives in one JSON file named by `ORDERS_DATA` (default `./data/orders.json`).

## Run

```
ORDERS_DATA=./data/orders.json PORT=3000 npm start
```

A missing data file starts from a seeded catalog and three API keys: `key-alice` and `key-bob` (customers) and `key-admin` (admin). Send the key in the `X-Api-Key` header.

## Endpoints

| Method and path | Who | Notes |
| --- | --- | --- |
| `GET /health` | anyone | no key needed |
| `GET /me` | any key | account and role |
| `GET /products`, `GET /products/:id` | any key | `limit`, `cursor`, `q`, `minPrice`, `maxPrice` (cents, inclusive) |
| `POST /products`, `PATCH /products/:id` | admin | |
| `POST /products/:id/stock` | admin | set on-hand quantity |
| `GET /reports/stock` | admin | stock report |
| `GET /reports/returns` | admin | approved returns per product per month |
| `POST /orders`, `GET /orders`, `GET /orders/:id` | any key | `GET /orders` takes `limit`, `offset`, `status` |
| `POST /orders/:id/pay`, `POST /orders/:id/cancel` | owner | |
| `POST /orders/:id/returns` | owner | body `{"lines":[{"productId","quantity"}]}`; within 30 days of payment |
| `GET /returns`, `GET /returns/:id` | any key | customers see their own returns, admin sees all; `GET /returns` takes `limit`, `cursor` |
| `POST /returns/:id/approve`, `POST /returns/:id/refuse` | admin | decide a requested return; approve restocks |
| `POST /webhooks`, `GET /webhooks` | admin | webhook endpoints |

Create an order with `{"region": "US", "lines": [{"productId": "prod_1", "quantity": 2}], "discountCodes": ["SAVE10"]}`.

Webhook deliveries are made by the dispatcher in `src/events/`; `npm start` runs it every five seconds.

## Development

```
npm ci
npm test
npm run lint
```

`createServer({ dataFile, clock?, transport? })` in `src/app.ts` builds the server; `createApp` also returns the dispatcher. Tests start it on port 0 and call it with `fetch` (see `tests/helpers.ts`).

Project standards live in `docs/standards/`.
