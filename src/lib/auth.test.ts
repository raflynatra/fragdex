import { eq } from "drizzle-orm"
import { handleOAuthUserInfo } from "better-auth/oauth2"
import { beforeEach, describe, expect, it } from "vitest"
import { migrateDatabase, openDatabase } from "@/db/connection"
import { accounts, sessions, users } from "@/db/schema"
import { E2E_AUTH_ENV } from "../../e2e/auth-env"
import { SESSION_COOKIE_NAME, seedSignedInUser, signSessionCookieValue } from "../../e2e/auth-session"
import { createAuth } from "./auth"
import { readAuthEnv, REQUIRED_AUTH_ENV } from "./auth-env"
import { safeNextPath, signInHref } from "./next-path"

let handle: ReturnType<typeof openDatabase>
let auth: ReturnType<typeof createAuth>

beforeEach(() => {
  handle = openDatabase(":memory:")
  migrateDatabase(handle.db)
  auth = createAuth(handle.db, E2E_AUTH_ENV)
})

const cookieHeaders = (token: string, secret = E2E_AUTH_ENV.SESSION_SECRET) =>
  new Headers({ cookie: `${SESSION_COOKIE_NAME}=${signSessionCookieValue(token, secret)}` })

describe("session lookup (the path the e2e harness relies on)", () => {
  it("resolves a seeded database session to its User", async () => {
    seedSignedInUser(handle.db, { token: "tok", email: "a@example.test", name: "Ann" })
    const session = await auth.api.getSession({ headers: cookieHeaders("tok") })
    expect(session?.user).toMatchObject({ name: "Ann", email: "a@example.test", canCreateSquads: false })
  })

  it("rejects an expired session, a deleted session and a cookie signed with another secret", async () => {
    seedSignedInUser(handle.db, { token: "old", email: "old@example.test", expiresAt: new Date(Date.now() - 1000) })
    seedSignedInUser(handle.db, { token: "gone", email: "gone@example.test" })
    seedSignedInUser(handle.db, { token: "forged", email: "forged@example.test" })
    handle.db.delete(sessions).where(eq(sessions.token, "gone")).run()
    expect(await auth.api.getSession({ headers: cookieHeaders("old") })).toBeNull()
    expect(await auth.api.getSession({ headers: cookieHeaders("gone") })).toBeNull()
    expect(await auth.api.getSession({ headers: cookieHeaders("forged", "another-secret-another-secret-0123456789") })).toBeNull()
  })

  it("sign-out deletes the session row", async () => {
    seedSignedInUser(handle.db, { token: "bye", email: "bye@example.test" })
    await auth.api.signOut({ headers: cookieHeaders("bye") })
    expect(handle.db.select().from(sessions).all()).toEqual([])
    expect(await auth.api.getSession({ headers: cookieHeaders("bye") })).toBeNull()
  })
})

describe("account linking by verified email", () => {
  async function signInWith(providerId: "discord" | "google", accountId: string, emailVerified: boolean) {
    const context = await auth.$context
    return handleOAuthUserInfo(
      { context, setCookie: () => {}, setSignedCookie: async () => {}, getCookie: () => null, getSignedCookie: async () => null } as never,
      {
        userInfo: { id: accountId, email: "same@example.test", name: "Same Person", emailVerified, image: null },
        account: { providerId, accountId, accessToken: "token" },
      },
    )
  }

  it("reaches one User when Discord and Google report the same verified email", async () => {
    const viaDiscord = await signInWith("discord", "d-1", true)
    const viaGoogle = await signInWith("google", "g-1", true)
    expect(viaDiscord.error).toBeFalsy()
    expect(viaGoogle.error).toBeFalsy()
    expect(handle.db.select().from(users).all()).toHaveLength(1)
    expect(handle.db.select({ providerId: accounts.providerId }).from(accounts).all().map((account) => account.providerId).sort()).toEqual(["discord", "google"])
  })

  it("does not link, nor create a User, from an unverified email", async () => {
    await signInWith("google", "g-1", true)
    await signInWith("discord", "d-1", false)
    expect(handle.db.select().from(users).all()).toHaveLength(1)
    expect(handle.db.select().from(accounts).all()).toHaveLength(1)
    const unverifiedFirst = (await signInWith("discord", "d-2", false))
    expect(unverifiedFirst.data).toBeNull()
  })
})

describe("auth env", () => {
  it("names every missing variable", () => {
    for (const name of REQUIRED_AUTH_ENV) {
      expect(() => readAuthEnv({ ...E2E_AUTH_ENV, [name]: "" })).toThrow(name)
    }
    expect(() => readAuthEnv({})).toThrow(/SESSION_SECRET.*OPERATOR_EMAIL/)
  })
  it("rejects a base URL that is not a URL, accepts a full set", () => {
    expect(() => readAuthEnv({ ...E2E_AUTH_ENV, PUBLIC_BASE_URL: "fragdex.example.com" })).toThrow("PUBLIC_BASE_URL")
    expect(readAuthEnv(E2E_AUTH_ENV).OPERATOR_EMAIL).toBe("operator@example.test")
  })
})

describe("next path", () => {
  it("keeps same-site paths and falls back to / for anything else", () => {
    expect(safeNextPath("/squad?mode=ranked")).toBe("/squad?mode=ranked")
    for (const unsafe of ["https://evil.example", "//evil.example", "/\\evil.example", "/\t/evil.example", "/\r/evil.example", "/\n/evil.example", "/a\x7fb", "squad", "", null, undefined]) expect(safeNextPath(unsafe)).toBe("/")
  })
  it("builds the sign-in link", () => {
    expect(signInHref("/m/1?tab=rounds")).toBe("/sign-in?next=%2Fm%2F1%3Ftab%3Drounds")
    expect(signInHref("/")).toBe("/sign-in")
  })
})
