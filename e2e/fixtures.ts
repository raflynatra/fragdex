import { test as base } from "@playwright/test"
import { SESSION_COOKIE_NAME, signSessionCookieValue } from "./auth-session"
import { E2E_AUTH_ENV } from "./auth-env"

export { expect } from "@playwright/test"

export const SIGNED_IN_TOKEN = "e2e-signed-in-session" // seeded by global-setup.ts
export const signedInCookie = (token: string) => ({
  name: SESSION_COOKIE_NAME,
  value: signSessionCookieValue(token, E2E_AUTH_ENV.SESSION_SECRET),
  url: E2E_AUTH_ENV.PUBLIC_BASE_URL,
  httpOnly: true,
  sameSite: "Lax" as const,
})

// Hot-linked valorant-api images (agent icons, rank emblems, weapon art) never settle without outbound network, so `load` never fires.
// No e2e test asserts on them, so every test aborts them (fast failure, deterministic layout in local unstyled webpack and CI alike).
// Every test is signed in (a seeded User and session row, cookie set here) unless it opts out with `test.use({ isSignedIn: false })`.
export const test = base.extend<{ blockExternalImages: void; isSignedIn: boolean; signedInSession: void }>({
  blockExternalImages: [
    async ({ context }, use) => {
      await context.route("https://media.valorant-api.com/**", (route) => route.abort())
      await use()
    },
    { auto: true },
  ],
  isSignedIn: [true, { option: true }],
  signedInSession: [
    async ({ context, isSignedIn }, use) => {
      if (isSignedIn) await context.addCookies([signedInCookie(SIGNED_IN_TOKEN)])
      await use()
    },
    { auto: true },
  ],
})
