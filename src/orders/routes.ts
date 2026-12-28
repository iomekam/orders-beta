import type { Principal } from "../auth/index.js";
import type { Router } from "../http/index.js";
import type { OrderService } from "./service.js";

export function registerOrderRoutes(router: Router<Principal>, orders: OrderService): void {
  router.post("/orders", (ctx) => ({
    status: 201,
    body: orders.create(ctx.principal, ctx.body),
  }));

  router.get("/orders", (ctx) => ({
    status: 200,
    body: orders.list(ctx.principal, ctx.query),
  }));

  router.get("/orders/:id", (ctx) => ({
    status: 200,
    body: orders.get(ctx.principal, ctx.params["id"] as string),
  }));

  router.post("/orders/:id/pay", (ctx) => ({
    status: 200,
    body: orders.pay(ctx.principal, ctx.params["id"] as string),
  }));

  router.post("/orders/:id/cancel", (ctx) => ({
    status: 200,
    body: orders.cancel(ctx.principal, ctx.params["id"] as string),
  }));
}
