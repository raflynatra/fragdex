// Env the e2e web server runs with (playwright.config.ts), and the test process signs cookies with. Placeholders: no real credentials.
export const E2E_BASE_URL = "http://localhost:3100"
export const E2E_KEY_ENCRYPTION_SECRET = "e2e-key-encryption-secret-0123456789abcdef" // web server and worker share it
export const E2E_AUTH_ENV = {
  SESSION_SECRET: "e2e-session-secret-0123456789abcdef0123456789abcdef",
  PUBLIC_BASE_URL: E2E_BASE_URL,
  DISCORD_CLIENT_ID: "e2e-discord-client-id",
  DISCORD_CLIENT_SECRET: "e2e-discord-client-secret",
  GOOGLE_CLIENT_ID: "e2e-google-client-id",
  GOOGLE_CLIENT_SECRET: "e2e-google-client-secret",
  OPERATOR_EMAIL: "operator@example.test",
}
