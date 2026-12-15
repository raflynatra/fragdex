import { test as base } from "@playwright/test"

export { expect } from "@playwright/test"

// Hot-linked valorant-api images (agent icons, rank emblems, weapon art) never settle without outbound network, so `load` never fires.
// No e2e test asserts on them, so every test aborts them (fast failure, deterministic layout in local unstyled webpack and CI alike).
export const test = base.extend<{ blockExternalImages: void }>({
  blockExternalImages: [
    async ({ context }, use) => {
      await context.route("https://media.valorant-api.com/**", (route) => route.abort())
      await use()
    },
    { auto: true },
  ],
})
