# Architecture standards

Modules live under `src/`: `http`, `catalog`, `orders`, `pricing`, `inventory`, `returns`, `events`, `auth` and `storage`. `src/app.ts` wires them together.

## ARCH-1: handlers call module services only

Route handlers (`src/<module>/routes.ts`) call the services of their module (or another module's public API). They do not read or write storage themselves. Enforced by `no-restricted-imports` in `eslint.config.js`.

## ARCH-2: modules import each other only through `index.ts`

Code in one module must not import another module's internals. Import `../pricing/index.js`, never `../pricing/calculate.js`. Enforced by `no-restricted-imports` in `eslint.config.js`.

## ARCH-3: money is integer cents

All amounts are integer cents. Rounding is half-up and happens only at line level; order totals are the sum of the line values. Not enforced by tooling.
