import { createHmac } from "node:crypto"
import type { openDatabase } from "@/db/connection"
import { sessions, users } from "@/db/schema"

// Test-only: how unit and e2e tests sign in without OAuth. They write the rows the real flow would (a User and a database
// session) and sign the cookie with the app's secret. Production code has no counterpart of this.

export const SESSION_COOKIE_NAME = "better-auth.session_token" // not "__Secure-": tests run on an http base URL

/** The cookie value Better Auth expects: `<token>.<base64 HMAC-SHA256 of token>`, URL-encoded. */
export function signSessionCookieValue(token: string, secret: string) {
  return encodeURIComponent(`${token}.${createHmac("sha256", secret).update(token).digest("base64")}`)
}

/** Inserts a User and a live session for them. Returns the user id. */
export function seedSignedInUser(
  db: ReturnType<typeof openDatabase>["db"],
  { token, email, name = "Test User", canCreateSquads = false, expiresAt = new Date(Date.now() + 7 * 24 * 60 * 60_000) }:
    { token: string; email: string; name?: string; canCreateSquads?: boolean; expiresAt?: Date },
) {
  const now = new Date()
  const id = `user-${token}`
  db.insert(users).values({ id, name, email, emailVerified: true, canCreateSquads, createdAt: now, updatedAt: now }).run()
  db.insert(sessions).values({ id: `session-${token}`, userId: id, token, expiresAt, createdAt: now, updatedAt: now }).run()
  return id
}
