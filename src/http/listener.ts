import type { IncomingMessage, ServerResponse } from "node:http";
import { notFound, toErrorResponse } from "./errors.js";
import { readJsonBody, sendJson } from "./json.js";
import type { Router } from "./router.js";

export interface ListenerOptions<P> {
  router: Router<P>;
  authenticate: (apiKey: string | undefined) => P;
}

export function createListener<P>(options: ListenerOptions<P>) {
  const { router, authenticate } = options;
  return async (req: IncomingMessage, res: ServerResponse): Promise<void> => {
    try {
      const url = new URL(req.url ?? "/", "http://localhost");
      const method = req.method ?? "GET";
      const match = router.match(method, url.pathname);
      if (!match) throw notFound("no such route");
      const header = req.headers["x-api-key"];
      const principal = match.isPublic
        ? (undefined as P)
        : authenticate(Array.isArray(header) ? header[0] : header);
      const body = method === "GET" ? undefined : await readJsonBody(req);
      const reply = await match.handler({
        method,
        path: url.pathname,
        params: match.params,
        query: url.searchParams,
        body,
        principal,
      });
      sendJson(res, reply.status, reply.body);
    } catch (err) {
      const { status, body } = toErrorResponse(err);
      sendJson(res, status, body);
    }
  };
}
