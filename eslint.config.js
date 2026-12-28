import tseslint from "typescript-eslint";

const MODULES = ["http", "catalog", "orders", "pricing", "inventory", "events", "auth", "storage", "returns"];

// ARCH-2: a module reaches another module only through that module's index.ts.
const internalsOf = (other) => ({
  group: [`../${other}/*`, `!../${other}/index.js`],
  message: `ARCH-2: import from ../${other}/index.js, not from ${other} internals.`,
});

export default tseslint.config(
  { ignores: ["node_modules/**", "coverage/**", "data/**"] },
  ...tseslint.configs.recommended,
  ...MODULES.map((module) => ({
    files: [`src/${module}/**/*.ts`],
    rules: {
      "no-restricted-imports": [
        "error",
        { patterns: MODULES.filter((m) => m !== module).map(internalsOf) },
      ],
    },
  })),
  {
    files: ["tests/**/*.ts"],
    rules: { "@typescript-eslint/no-explicit-any": "off" },
  },
  {
    // ARCH-1: route handlers call module services; they never touch storage.
    files: ["src/*/routes.ts"],
    rules: {
      "no-restricted-imports": [
        "error",
        {
          patterns: [
            {
              group: ["**/storage", "**/storage/*", "**/storage/**"],
              message: "ARCH-1: handlers must call services, not import storage.",
            },
            ...MODULES.map(internalsOf),
          ],
        },
      ],
    },
  },
);
