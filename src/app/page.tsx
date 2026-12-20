import { Suspense } from "react"
import Link from "next/link"
import { redirect } from "next/navigation"
import { EmptyBox, LoadingBox } from "@/components/layout/state-box"
import { openDatabase } from "@/db/connection"
import { canCreateSquads, getUser, listUserSquads } from "@/db/squads"
import { squadHref } from "@/lib/act-filter"
import { readAuthEnv } from "@/lib/auth-env"
import { getCurrentUser, requireUser } from "@/lib/session"
import { CreateSquadForm } from "./create-squad-form"
import { Landing } from "./landing"
import { SectionHeading } from "@/components/atoms/section-heading"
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
  if (userSquads.length === 0 && !isCreator) {
    return <EmptyBox message="You are not in a Squad yet" hint="Ask a friend for an Invite Link to join theirs." />
  }
  return (
    <div className="space-y-6">
      {userSquads.length > 0 && (
        <ul className="space-y-2">
          {userSquads.map((userSquad) => (
            <li key={userSquad.squadId}>
              <Link href={squadHref(userSquad.slug)} className="flex items-center justify-between gap-4 rounded-lg border border-border bg-muted/30 p-4 outline-none hover:bg-muted/50 focus-visible:ring-2 focus-visible:ring-ring">
                <span className="font-display text-lg font-semibold">{userSquad.name}</span>
                <span className="text-sm capitalize text-muted-foreground">{userSquad.role}</span>
              </Link>
            </li>
          ))}
        </ul>
      )}
      {showCreateForm && (
        <section aria-labelledby="create-squad-heading" className="rounded-lg border border-border bg-muted/30 p-4">
          <SectionHeading as="h2" id="create-squad-heading" className="mb-3">Create a Squad</SectionHeading>
          <CreateSquadForm />
        </section>
      )}
    </div>
  )
}

/** Signed out: the landing, which reads no user or Squad data. Signed in: the Squad picker, under the site header. */
async function Home({ searchParams }: { searchParams: Promise<{ create?: string }> }) {
  if (!(await getCurrentUser())) return <Landing />
  return (
    <>
      <SiteHeader />
      <main className="mx-auto w-full max-w-7xl flex-1">
        <div className="p-6">
          <SectionHeading as="h1" className="mb-4">Your Squads</SectionHeading>
          <Suspense fallback={<LoadingBox className="h-24" />}>
            <SquadPicker searchParams={searchParams} />
          </Suspense>
        </div>
      </main>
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
