import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";

const eslintConfig = defineConfig([
  ...nextVitals,
  ...nextTs,
  // ADR-3: only the worker may import the HenrikDev client (it holds the API key).
  {
    files: ["src/**/*.{ts,tsx}"],
    ignores: ["src/worker/**", "src/lib/henrikdev/**"],
    rules: {
      "no-restricted-imports": ["error", {
        patterns: [{
          group: ["**/henrikdev", "**/henrikdev/*", "@/lib/henrikdev", "@/lib/henrikdev/*"],
          message: "Only the worker (src/worker, worker.ts) may import the HenrikDev client (ADR-3).",
        }],
      }],
    },
  },
  // Override default ignores of eslint-config-next.
  globalIgnores([
    // Default ignores of eslint-config-next:
    ".next/**",
    "out/**",
    "build/**",
    "next-env.d.ts",
  ]),
]);

export default eslintConfig;
