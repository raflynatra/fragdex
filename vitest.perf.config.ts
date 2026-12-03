import { defineConfig } from "vitest/config"
import path from "node:path"

// Opt-in NFR-4 check (see src/db/performance.test.ts): synthetic setup and slow queries need minutes.
export default defineConfig({
  resolve: { alias: { "@": path.resolve(__dirname, "src") } },
  test: { environment: "node", include: ["src/db/performance.test.ts"], testTimeout: 600_000, hookTimeout: 600_000 },
})
