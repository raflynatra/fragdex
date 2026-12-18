// Env the web app needs to authenticate (ADR-006). Read at request/start time, never at import, so `next build` needs none of it.
export const REQUIRED_AUTH_ENV = [
  "SESSION_SECRET",
  "PUBLIC_BASE_URL",
  "DISCORD_CLIENT_ID",
  "DISCORD_CLIENT_SECRET",
  "GOOGLE_CLIENT_ID",
  "GOOGLE_CLIENT_SECRET",
  "OPERATOR_EMAIL",
] as const

export type AuthEnv = Record<(typeof REQUIRED_AUTH_ENV)[number], string>

/** Reads the required variables; throws naming every missing (or blank) one, and a base URL that is not a URL. */
export function readAuthEnv(source: Record<string, string | undefined> = process.env): AuthEnv {
  const missing = REQUIRED_AUTH_ENV.filter((name) => !source[name]?.trim())
  if (missing.length > 0) throw new Error(`Missing required environment variable${missing.length > 1 ? "s" : ""}: ${missing.join(", ")}. See .env.example.`)
  const env = Object.fromEntries(REQUIRED_AUTH_ENV.map((name) => [name, source[name]!.trim()])) as AuthEnv
  try {
    new URL(env.PUBLIC_BASE_URL)
  } catch {
    throw new Error("PUBLIC_BASE_URL must be an absolute URL such as https://fragdex.example.com")
  }
  return env
}

/** Start-up check: dev and `next build` rethrow; production start logs and exits, since a throw only makes `next start` log "Failed to prepare server" and keep answering 500. */
export function assertAuthEnvOrExit() {
  try {
    readAuthEnv()
  } catch (error) {
    if (process.env.NODE_ENV !== "production" || process.env.NEXT_PHASE === "phase-production-build") throw error
    console.error(error instanceof Error ? error.message : error)
    process.exit(1)
  }
}
