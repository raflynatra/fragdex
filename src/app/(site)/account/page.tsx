import { Suspense } from "react"
import { EmptyBox, LoadingBox } from "@/components/layout/state-box"
import { openDatabase } from "@/db/connection"
import { listAccountSquads } from "@/db/account"
import { requireUser } from "@/lib/session"
import { DeleteAccountControl } from "./delete-account-control"
import { SquadRow } from "./squad-row"

async function AccountSquads() {
  const user = await requireUser()
  const { sqlite, db } = openDatabase()
  const accountSquads = listAccountSquads(db, user.id)
  sqlite.close()
  return (
    <div className="space-y-8">
      <section aria-labelledby="account-squads-heading">
        <h2 id="account-squads-heading" className="mb-3 font-display text-lg font-semibold">Your Squads</h2>
        {accountSquads.length === 0 ? (
          <EmptyBox message="You are not in a Squad yet" hint="Ask a friend for an Invite Link to join theirs." />
        ) : (
          <ul className="space-y-2">
            {accountSquads.map((accountSquad) => <SquadRow key={accountSquad.squadId} squad={accountSquad} />)}
          </ul>
        )}
      </section>
      <section aria-labelledby="account-danger-heading">
        <h2 id="account-danger-heading" className="font-display text-lg font-semibold">Danger zone</h2>
        <DeleteAccountControl />
      </section>
    </div>
  )
}

export default function AccountPage() {
  return (
    <div className="p-6">
      <h1 className="mb-4 font-display text-2xl font-semibold uppercase tracking-wider">Account</h1>
      <Suspense fallback={<LoadingBox className="h-24" />}>
        <AccountSquads />
      </Suspense>
    </div>
  )
}
