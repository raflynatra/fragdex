import { Suspense } from "react"
import Link from "next/link"
import { redirect } from "next/navigation"
import { LoadingBox } from "@/components/layout/state-box"
import { openDatabase } from "@/db/connection"
import { canCreateSquads, getUser, listUserSquads } from "@/db/squads"
import { squadHref } from "@/lib/act-filter"
import { readAuthEnv } from "@/lib/auth-env"
import { getCurrentUser, requireUser } from "@/lib/session"
import { CreateSquadForm } from "./create-squad-form"
import { Landing } from "./landing"
import { SectionHeading } from "@/components/atoms/section-heading"
import { PublicScreen } from "@/components/public/public-screen"
import { SiteHeader } from "@/components/layout/site-header"

async function SquadPicker({ searchParams }: { searchParams: Promise<{ create?: string }> }) {
  const { create } = await searchParams
  const user = await requireUser()
  const { sqlite, db } = openDatabase()
  const userSquads = listUserSquads(db, user.id)
  const userRow = getUser(db, user.id) // fresh row: the Creator flag changes under a live session
  sqlite.close()
  const isCreator = userRow !== null && canCreateSquads(userRow, readAuthEnv().OPERATOR_EMAIL)

  // One Squad goes straight in, unless a Creator asked for the create form (?create=1, from the account menu).
  const showCreateForm = isCreator && (create === "1" || userSquads.length === 0)
  if (userSquads.length === 1 && !showCreateForm) redirect(squadHref(userSquads[0].slug))
  const squadsList = (
    <ul className="flex flex-col gap-2">
      {userSquads.map((userSquad) => (
        <li key={userSquad.squadId}>
          <Link href={squadHref(userSquad.slug)} className="flex min-h-14 items-center justify-between gap-3 rounded-xl border border-border bg-background/50 px-4 outline-none hover:border-primary/50 hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring">
            <span className="min-w-0 truncate font-display text-xl font-semibold tracking-wide">{userSquad.name}</span>
            <span className="text-sm capitalize text-muted-foreground">{userSquad.role}</span>
          </Link>
        </li>
      ))}
    </ul>
  )
  const createSection = (
    <section aria-labelledby="create-squad-heading" className="rounded-xl border border-border bg-background/50 p-4">
      <SectionHeading as="h2" id="create-squad-heading" className="mb-3">Create a Squad</SectionHeading>
      <CreateSquadForm />
    </section>
  )
  if (userSquads.length === 0 && !isCreator) {
    return <PublicScreen eyebrow="Your Squads" title="You are not in a Squad yet" lead="Ask a friend for an Invite Link to join theirs." />
  }
  if (userSquads.length === 0) {
    return <PublicScreen eyebrow="Your Squads" title="Create a Squad" lead="You are a Creator. Name it now; you add players and an API Key in Settings next."><CreateSquadForm /></PublicScreen>
  }
  return (
    <PublicScreen isWide eyebrow="Your Squads" title="Pick a Squad">
      {squadsList}
      {showCreateForm && createSection}
    </PublicScreen>
  )
}

/** Signed out: the landing, which reads no user or Squad data. Signed in: the Squad picker, under the site header. */
async function Home({ searchParams }: { searchParams: Promise<{ create?: string }> }) {
  if (!(await getCurrentUser())) return <Landing />
  return (
    <>
      <SiteHeader />
      <Suspense fallback={<PublicScreen eyebrow="Your Squads" title="Your Squads" />}>
        <SquadPicker searchParams={searchParams} />
      </Suspense>
    </>
  )
}

export default function HomePage({ searchParams }: { searchParams: Promise<{ create?: string }> }) {
  return (
    <Suspense fallback={<LoadingBox className="m-6 h-24" />}>
      <Home searchParams={searchParams} />
    </Suspense>
  )
}
