export interface Context<P> {
  method: string;
  path: string;
  params: Record<string, string>;
  query: URLSearchParams;
  body: unknown;
  principal: P;
}

export interface Reply {
  status: number;
  body?: unknown;
}

export type Handler<P> = (ctx: Context<P>) => Reply | Promise<Reply>;

interface Route<P> {
  method: string;
  segments: string[];
  handler: Handler<P>;
  isPublic: boolean;
}

export interface Match<P> {
  handler: Handler<P>;
  params: Record<string, string>;
  isPublic: boolean;
}

export class Router<P> {
  private readonly routes: Route<P>[] = [];

  add(method: string, pattern: string, handler: Handler<P>, options: { public?: boolean } = {}): void {
    this.routes.push({
      method: method.toUpperCase(),
      segments: split(pattern),
      handler,
      isPublic: options.public === true,
    });
  }

  get(pattern: string, handler: Handler<P>, options?: { public?: boolean }): void {
    this.add("GET", pattern, handler, options);
  }

  post(pattern: string, handler: Handler<P>, options?: { public?: boolean }): void {
    this.add("POST", pattern, handler, options);
  }

  patch(pattern: string, handler: Handler<P>, options?: { public?: boolean }): void {
    this.add("PATCH", pattern, handler, options);
  }

  match(method: string, path: string): Match<P> | undefined {
    const parts = split(path);
    for (const route of this.routes) {
      if (route.method !== method.toUpperCase()) continue;
      const params = matchSegments(route.segments, parts);
      if (params) return { handler: route.handler, params, isPublic: route.isPublic };
    }
    return undefined;
  }
}

function split(path: string): string[] {
  return path.split("/").filter((s) => s !== "");
}

function matchSegments(pattern: string[], parts: string[]): Record<string, string> | undefined {
  if (pattern.length !== parts.length) return undefined;
  const params: Record<string, string> = {};
  for (let i = 0; i < pattern.length; i++) {
    const want = pattern[i] as string;
    const got = parts[i] as string;
    if (want.startsWith(":")) {
      params[want.slice(1)] = decodeURIComponent(got);
    } else if (want !== got) {
      return undefined;
    }
  }
  return params;
}
