import { headers } from "next/headers"
import { redirect } from "next/navigation"
import { connection } from "next/server"
import { openDatabase } from "@/db/connection"
import { claimUnownedSquadIfOperator, isOperator } from "@/db/squads"
import { getAuth } from "./auth"
import { readAuthEnv } from "./auth-env"
import { signInHref } from "./next-path"

/** The first time the Operator (OPERATOR_EMAIL, case-insensitive) is resolved, they claim the unowned migrated Squad (ADR-007). Idempotent. */
function claimMigratedSquadIfOperator(user: { id: string; email: string }) {
  const { sqlite, db } = openDatabase()
  try {
    claimUnownedSquadIfOperator(db, user, readAuthEnv().OPERATOR_EMAIL)
  } finally {
    sqlite.close()
  }
}

/** The signed-in User for this request (a database lookup of the session cookie), or null. Request-time: call it behind Suspense. */
export async function getCurrentUser() {
  // Waits for the real request: with partialPrefetching, Next renders each response a second time (the runtime prefetch it
  // embeds), and that pass would repeat every synchronous query behind the access check (next/dist/docs: connection()).
  await connection()
  const requestHeaders = await headers() // first: during prerender this postpones before any env is read
  const session = await getAuth().api.getSession({ headers: requestHeaders })
  if (session) claimMigratedSquadIfOperator(session.user)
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

/** Whether this User is the Operator (OPERATOR_EMAIL). Request-time: reads env. */
export function isOperatorUser(user: { email: string }) {
  return isOperator(user, readAuthEnv().OPERATOR_EMAIL)
}
