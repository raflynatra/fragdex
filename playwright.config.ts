import { defineConfig } from "@playwright/test"
import { E2E_AUTH_ENV, E2E_KEY_ENCRYPTION_SECRET } from "./e2e/auth-env"

const port = 3100

// CI (CI=1, set by GitHub Actions) and E2E_PRODUCTION=1 run against `next start` on a build made beforehand (`npm run build`, without the e2e env vars below: they are read at runtime only).
// Production has real Tailwind, no on-demand compiles and no StrictMode double effects, so it is the deterministic mode.
// Locally we default to `next dev --webpack` (no build step): Tailwind is wired only through `turbopack.rules` (next.config.ts), so those pages are unstyled,
// and Turbopack cannot resolve `next` through the worktree node_modules junction. Use `npm run build && E2E_PRODUCTION=1 npm run test:e2e` where there is no junction.
const isProduction = Boolean(process.env.CI || process.env.E2E_PRODUCTION)
if (isProduction) process.env.E2E_PRODUCTION = "1" // the spec files (worker processes) read it too

export default defineConfig({
  testDir: "e2e",
  globalSetup: "./e2e/global-setup.ts",
  fullyParallel: false,
  workers: 1,
  timeout: 60_000,
  expect: { timeout: 15_000 }, // first hits compile on demand in dev
  use: { baseURL: E2E_AUTH_ENV.PUBLIC_BASE_URL, browserName: "chromium" },
  webServer: {
    command: isProduction ? `npx next start -p ${port}` : `npx next dev --webpack -p ${port}`,
    // Probe a static route: "/" opens data/e2e.db, and on Windows the server's open handle makes globalSetup's rmSync fail with EPERM.
    url: `http://localhost:${port}/favicon.ico`,
    reuseExistingServer: false,
    timeout: 120_000,
    // The worker started by e2e/harness.ts writes this same status file; the sync popover reads it.
    env: { FRAGDEX_DB_PATH: "data/e2e.db", FRAGDEX_CONFIG_STATUS_PATH: "data/e2e-config-status.json", KEY_ENCRYPTION_SECRET: E2E_KEY_ENCRYPTION_SECRET, ...E2E_AUTH_ENV },
  },
})

