import { requireAdmin, type Principal } from "../auth/index.js";
import type { Router } from "../http/index.js";
import type { InventoryService } from "./service.js";

export function registerInventoryRoutes(router: Router<Principal>, inventory: InventoryService): void {
  router.post("/products/:id/stock", (ctx) => {
    requireAdmin(ctx.principal);
    return { status: 200, body: inventory.setOnHand(ctx.params["id"] as string, ctx.body) };
  });

  router.get("/reports/stock", (ctx) => {
    requireAdmin(ctx.principal);
    return { status: 200, body: inventory.stockReport() };
  });
}
