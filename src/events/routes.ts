import { requireAdmin, type Principal } from "../auth/index.js";
import type { Router } from "../http/index.js";
import type { WebhookService } from "./service.js";

export function registerWebhookRoutes(router: Router<Principal>, webhooks: WebhookService): void {
  router.post("/webhooks", (ctx) => {
    requireAdmin(ctx.principal);
    return { status: 201, body: webhooks.register(ctx.body) };
  });

  router.get("/webhooks", (ctx) => {
    requireAdmin(ctx.principal);
    return { status: 200, body: webhooks.list() };
  });
}
