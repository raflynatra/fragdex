// Runs once when the server starts: a missing secret or OAuth credential stops the web app, naming the variable (ADR-006).
export async function register() {
  if (process.env.NEXT_RUNTIME !== "nodejs") return
  const { readAuthEnv } = await import("@/lib/auth-env")
  try {
    readAuthEnv()
  } catch (error) {
    // Throwing only makes `next start` log "Failed to prepare server" and keep answering 500, so a deploy would look healthy. Exit instead (dev keeps the overlay).
    if (process.env.NODE_ENV !== "production" || process.env.NEXT_PHASE === "phase-production-build") throw error
    console.error(error instanceof Error ? error.message : error)
    process.exit(1)
  }
}
