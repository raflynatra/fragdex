import { expect, it, vi } from "vitest"
import { dismissLinkBanner } from "./link-banner"

const setCookie = vi.hoisted(() => vi.fn())
vi.mock("next/headers", () => ({ cookies: async () => ({ set: setCookie }) }))
vi.mock("@/lib/squad-access", () => ({ requireSquadAccessForAction: async () => ({ squadId: 7, user: { id: "viewer" } }) }))

it.each([["https://fragdex.example.com", true], ["http://localhost:3000", false]])("on %s sets a year-long httpOnly cookie named from the Squad and User, secure: %s", async (publicBaseUrl, isSecure) => {
  vi.stubEnv("PUBLIC_BASE_URL", publicBaseUrl)
  await dismissLinkBanner("squad")
  expect(setCookie).toHaveBeenLastCalledWith("link-banner-dismissed-7-viewer", "1", { maxAge: 31_536_000, path: "/", sameSite: "lax", httpOnly: true, secure: isSecure })
})
