import type { Router } from "../http/index.js";
import type { Principal } from "./service.js";

export function registerAuthRoutes(router: Router<Principal>): void {
  router.get("/me", (ctx) => ({
    status: 200,
    body: { accountId: ctx.principal.accountId, role: ctx.principal.role },
  }));
}
