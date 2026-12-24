import { expect, test } from "./fixtures"

for (const path of ["/", "/sign-in", "/s/squad", "/account", "/api/auth/get-session"]) {
  test(`${path} sends the security headers`, async ({ page }) => {
    const headers = (await page.request.get(path)).headers()
    expect(headers["content-security-policy"]).toBe("frame-ancestors 'none'; base-uri 'self'; object-src 'none'")
    expect(headers["x-frame-options"]).toBe("DENY")
    expect(headers["x-content-type-options"]).toBe("nosniff")
    expect(headers["referrer-policy"]).toBe("same-origin")
    expect(headers["x-powered-by"]).toBeUndefined()
    expect(headers["strict-transport-security"]).toBeUndefined() // plain HTTP run; Caddy adds it over HTTPS
  })
}
