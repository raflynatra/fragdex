import { defineConfig } from "@playwright/test"

const port = 3100

// ponytail: dev server with webpack (Turbopack cannot resolve `next` through the worktree node_modules junction); switch to `next build && next start` if dev compile time hurts.
export default defineConfig({
  testDir: "e2e",
  globalSetup: "./e2e/global-setup.ts",
  fullyParallel: false,
  workers: 1,
  timeout: 60_000,
  expect: { timeout: 15_000 }, // first hits compile on demand in dev
  use: { baseURL: `http://localhost:${port}`, browserName: "chromium" },
  webServer: {
    command: `npx next dev --webpack -p ${port}`,
    // Probe a static route: "/" opens data/e2e.db, and on Windows the server's open handle makes globalSetup's rmSync fail with EPERM.
    url: `http://localhost:${port}/favicon.ico`,
    reuseExistingServer: false,
    timeout: 120_000,
    // The worker started by e2e/harness.ts writes this same status file; the sync popover reads it.
    env: { FRAGDEX_DB_PATH: "data/e2e.db", FRAGDEX_CONFIG_STATUS_PATH: "data/e2e-config-status.json" },
  },
})

