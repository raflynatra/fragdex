import { headers } from "next/headers"
import { redirect } from "next/navigation"
import { getAuth } from "./auth"
import { signInHref } from "./next-path"

/** The signed-in User for this request (a database lookup of the session cookie), or null. Request-time: call it behind Suspense. */
export async function getCurrentUser() {
  const requestHeaders = await headers() // first: during prerender this postpones before any env is read
  const session = await getAuth().api.getSession({ headers: requestHeaders })
  return session?.user ?? null
}

/** Data-layer guard (the proxy's cookie check is only optimistic): redirects to sign-in, returning here afterwards. */
export async function requireUser() {
  const user = await getCurrentUser()
  if (!user) redirect(signInHref((await headers()).get("x-fragdex-next") ?? "/")) // x-fragdex-next is set by proxy.ts
  return user
}

/** For server actions: an unauthenticated call is rejected, not redirected. */
export async function requireUserForAction() {
  const user = await getCurrentUser()
  if (!user) throw new Error("Not signed in")
  return user
}
