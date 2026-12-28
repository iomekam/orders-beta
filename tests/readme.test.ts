import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const readme = readFileSync(new URL("../README.md", import.meta.url), "utf8");
const rows = readme.split("\n").filter((l) => l.startsWith("|"));
const rowFor = (needle: string) => rows.find((r) => r.includes(needle));

describe("README endpoint table (acceptance 37)", () => {
  const cases: [string, RegExp][] = [
    ["POST /orders/:id/returns", /owner/i],
    ["GET /returns`", /any key/i],
    ["GET /returns/:id", /any key/i],
    ["POST /returns/:id/approve", /admin/i],
    ["POST /returns/:id/refuse", /admin/i],
    ["GET /reports/returns", /admin/i],
  ];
  for (const [endpoint, who] of cases) {
    it(`lists ${endpoint.replace("`", "")} with who may call it`, () => {
      const row = rowFor(endpoint);
      expect(row, `no table row mentions ${endpoint}`).toBeDefined();
      const cells = row!.split("|").map((c) => c.trim());
      expect(cells[2]).toMatch(who);
    });
  }

  it("lists the GET /products query parameters", () => {
    const row = rowFor("`GET /products`");
    expect(row, "no table row mentions GET /products").toBeDefined();
    const cells = row!.split("|").map((c) => c.trim());
    for (const param of ["minPrice", "maxPrice", "limit", "cursor", "q"]) {
      expect(cells[3]).toContain(param);
    }
  });
});
