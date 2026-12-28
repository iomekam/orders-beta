import type { Principal } from "../auth/index.js";
import type { Router } from "../http/index.js";
import type { ReturnService } from "./service.js";

export function registerReturnRoutes(router: Router<Principal>, returns: ReturnService): void {
  router.post("/orders/:id/returns", (ctx) => ({
    status: 201,
    body: returns.request(ctx.principal, ctx.params["id"] as string, ctx.body),
  }));

  router.get("/returns", (ctx) => ({
    status: 200,
    body: returns.list(ctx.principal, ctx.query),
  }));

  router.get("/returns/:id", (ctx) => ({
    status: 200,
    body: returns.get(ctx.principal, ctx.params["id"] as string),
  }));
}
