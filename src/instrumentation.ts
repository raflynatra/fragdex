// Runs once when the server starts: a missing secret or OAuth credential stops the web app, naming the variable (ADR-006).
export async function register() {
  if (process.env.NEXT_RUNTIME !== "nodejs") return
  const { assertAuthEnvOrExit } = await import("@/lib/auth-env")
  assertAuthEnvOrExit()
}
