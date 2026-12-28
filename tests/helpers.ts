import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import type { AddressInfo } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createApp } from "../src/app.js";
import type { WebhookTransport } from "../src/events/index.js";

export const KEYS = {
  alice: "key-alice",
  bob: "key-bob",
  admin: "key-admin",
} as const;

export interface FakeClock {
  (): Date;
  advance(ms: number): void;
  set(iso: string): void;
}

export function fakeClock(startIso = "2026-06-01T12:00:00.000Z"): FakeClock {
  let now = Date.parse(startIso);
  const clock = (() => new Date(now)) as FakeClock;
  clock.advance = (ms) => {
    now += ms;
  };
  clock.set = (iso) => {
    now = Date.parse(iso);
  };
  return clock;
}

export interface TestServer {
  baseUrl: string;
  dataFile: string;
  clock: FakeClock;
  dispatcher: ReturnType<typeof createApp>["dispatcher"];
  call(
    key: string | undefined,
    method: string,
    path: string,
    body?: unknown,
  ): Promise<{ status: number; body: any }>;
  close(): Promise<void>;
}

export async function startTestServer(
  opts: { transport?: WebhookTransport; clock?: FakeClock; initialData?: unknown } = {},
): Promise<TestServer> {
  const dir = mkdtempSync(join(tmpdir(), "orders-api-"));
  const dataFile = join(dir, "orders.json");
  const clock = opts.clock ?? fakeClock();
  if (opts.initialData !== undefined) writeFileSync(dataFile, JSON.stringify(opts.initialData));
  const { server, dispatcher } = createApp({ dataFile, clock, transport: opts.transport });
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  const baseUrl = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;

  return {
    baseUrl,
    dataFile,
    clock,
    dispatcher,
    async call(key, method, path, body) {
      const headers: Record<string, string> = {};
      if (key !== undefined) headers["x-api-key"] = key;
      if (body !== undefined) headers["content-type"] = "application/json";
      const res = await fetch(baseUrl + path, {
        method,
        headers,
        body: body === undefined ? undefined : JSON.stringify(body),
      });
      const text = await res.text();
      return { status: res.status, body: text === "" ? undefined : JSON.parse(text) };
    },
    async close() {
      await new Promise<void>((resolve) => server.close(() => resolve()));
      rmSync(dir, { recursive: true, force: true });
    },
  };
}
