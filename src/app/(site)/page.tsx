import { Suspense } from "react"
import Link from "next/link"
import { redirect } from "next/navigation"
import { EmptyBox, LoadingBox } from "@/components/layout/state-box"
import { openDatabase } from "@/db/connection"
import { listUserSquads } from "@/db/squads"
import { squadHref } from "@/lib/act-filter"
import { requireUser } from "@/lib/session"

async function SquadPicker() {
  const user = await requireUser()
  const { sqlite, db } = openDatabase()
  const userSquads = listUserSquads(db, user.id)
  sqlite.close()

  if (userSquads.length === 1) redirect(squadHref(userSquads[0].slug))
  if (userSquads.length === 0) {
    return <EmptyBox message="You are not in a Squad yet" hint="Ask a friend for an Invite Link to join theirs." />
  }
  return (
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
  )
}

export default function SquadPickerPage() {
  return (
    <div className="p-6">
      <h1 className="mb-4 font-display text-2xl font-semibold uppercase tracking-wider">Your Squads</h1>
      <Suspense fallback={<LoadingBox className="h-24" />}>
        <SquadPicker />
      </Suspense>
    </div>
  )
}
