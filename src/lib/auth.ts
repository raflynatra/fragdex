import { betterAuth } from "better-auth"
import { drizzleAdapter } from "better-auth/adapters/drizzle"
import { APIError } from "better-auth/api"
import { nextCookies } from "better-auth/next-js"
import { openDatabase } from "@/db/connection"
import { accounts, sessions, users, verifications } from "@/db/schema"
import { readAuthEnv, type AuthEnv } from "./auth-env"

/**
 * Better Auth on our SQLite file (ADR-006): Discord and Google OAuth, database sessions (rows in `sessions`, referenced by a
 * signed http-only SameSite=Lax cookie, Secure when the public URL is https). Accounts link by verified email only: Better
 * Auth links a second provider to an existing User only when that provider reports the email as verified (no `trustedProviders`).
 */
export function createAuth(db: ReturnType<typeof openDatabase>["db"], env: AuthEnv) {
  return betterAuth({
    appName: "Fragdex",
    baseURL: env.PUBLIC_BASE_URL,
    secret: env.SESSION_SECRET,
    database: drizzleAdapter(db, { provider: "sqlite", schema: { user: users, session: sessions, account: accounts, verification: verifications } }),
    user: {
      fields: { image: "avatar" },
      additionalFields: { canCreateSquads: { type: "boolean", defaultValue: false, input: false } },
    },
    socialProviders: {
      discord: { clientId: env.DISCORD_CLIENT_ID, clientSecret: env.DISCORD_CLIENT_SECRET },
      google: { clientId: env.GOOGLE_CLIENT_ID, clientSecret: env.GOOGLE_CLIENT_SECRET },
    },
    account: { accountLinking: { enabled: true }, encryptOAuthTokens: true },
    session: { cookieCache: { enabled: false } }, // every read hits the sessions table, so sign-out takes effect at once
    advanced: { useSecureCookies: env.PUBLIC_BASE_URL.startsWith("https://"), defaultCookieAttributes: { httpOnly: true, sameSite: "lax" } },
    databaseHooks: {
      user: {
        create: {
          before: async (user) => {
            if (!user.emailVerified) throw new APIError("FORBIDDEN", { message: "Your provider reports this email as unverified. Verify it there and try again." })
          },
        },
      },
    },
    plugins: [nextCookies()], // last: lets server actions set/clear the session cookie
  })
}

let auth: ReturnType<typeof createAuth> | undefined

/** The process-wide instance, built on first use so missing env surfaces as a named error, not an import failure. */
export function getAuth() {
  auth ??= createAuth(openDatabase().db, readAuthEnv()) // the connection stays open for the process, like the library expects
  return auth
}
