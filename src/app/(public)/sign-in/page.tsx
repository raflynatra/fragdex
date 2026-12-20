import { Suspense } from "react"
import { openDatabase } from "@/db/connection"
import { getSquadNameByInviteToken } from "@/db/invites"
import { PublicScreen } from "@/components/public/public-screen"
import { SignInButtons } from "./sign-in-buttons"

const invitePathPattern = /^\/invite\/([A-Za-z0-9_-]+)$/

/** The Squad name behind a `next` that is an Invite Link, or null (not an invite, or a revoked or unknown link, which looks like plain sign-in). Nothing else about the Squad is read. */
function inviteSquadName(next: string): string | null {
  const token = invitePathPattern.exec(next)?.[1]
  if (!token) return null
  const { sqlite, db } = openDatabase()
  try {
    return getSquadNameByInviteToken(db, token)
  } finally {
    sqlite.close()
  }
}

async function SignIn({ searchParams }: { searchParams: PageProps<"/sign-in">["searchParams"] }) {
  const { next, error } = await searchParams
  const nextPath = typeof next === "string" ? next : "/"
  const squadName = inviteSquadName(nextPath)
  return (
    <PublicScreen
      withMap={squadName !== null}
      eyebrow={squadName ? "Invite Link" : "Welcome"}
      title={squadName ? <>Sign in to join <span className="normal-case">{squadName}</span></> : "Sign in"}
      lead={squadName ? "You will join the Squad straight after signing in." : "Valorant squad stats, for your Squad only."}
    >
      <SignInButtons next={nextPath} errorCode={typeof error === "string" ? error : null} />
      <p className="text-center text-xs text-muted-foreground">Discord and Google accounts with the same verified email reach the same account.</p>
    </PublicScreen>
  )
}

export default function SignInPage(props: PageProps<"/sign-in">) {
  return (
    <Suspense fallback={<PublicScreen eyebrow="Welcome" title="Sign in" />}>
      <SignIn searchParams={props.searchParams} />
    </Suspense>
  )
}
