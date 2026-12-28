import { requireAdmin, type Principal } from "../auth/index.js";
import { asObject, type Router } from "../http/index.js";
import type { CatalogService } from "./service.js";

export function registerCatalogRoutes(router: Router<Principal>, catalog: CatalogService): void {
  router.get("/products", (ctx) => {
    const page = catalog.list(ctx.query);
    return { status: 200, body: page };
  });

  router.get("/products/:id", (ctx) => ({
    status: 200,
    body: catalog.get(ctx.params["id"] as string),
  }));

  router.post("/products", (ctx) => {
    requireAdmin(ctx.principal);
    return { status: 201, body: catalog.create(asObject(ctx.body)) };
  });

  router.patch("/products/:id", (ctx) => {
    requireAdmin(ctx.principal);
    return {
      status: 200,
      body: catalog.update(ctx.params["id"] as string, asObject(ctx.body)),
    };
  });
}
