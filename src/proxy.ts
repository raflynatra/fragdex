import { NextResponse, type NextRequest } from "next/server"
import { getSessionCookie } from "better-auth/cookies"
import { signInHref } from "@/lib/next-path"

// Optimistic gate only: it checks that a session cookie exists, not that it is valid. Every page and server action still
// verifies the session against the database (src/lib/session.ts), so an expired or revoked cookie gets no data.
export function proxy(request: NextRequest) {
  const { pathname, search } = request.nextUrl
  const requestHeaders = new Headers(request.headers)
  requestHeaders.set("x-fragdex-next", pathname + search) // lets requireUser() send a stale-cookie visitor back here too
  // "/" is the signed-out landing; the page itself sends a signed-in User on, and shows a visitor no data.
  if (pathname !== "/" && !getSessionCookie(request)) return NextResponse.redirect(new URL(signInHref(pathname + search), request.url))
  return NextResponse.next({ request: { headers: requestHeaders } })
}

// Public: the sign-in page, the auth API (OAuth callbacks), and static assets.
export const config = { matcher: ["/((?!sign-in/|sign-in$|api/auth/|api/auth$|_next/static|_next/image|favicon.ico).*)"] }
