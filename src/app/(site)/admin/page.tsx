import { Suspense } from "react"
import { notFound } from "next/navigation"
import { LoadingBox } from "@/components/layout/state-box"
import { openDatabase } from "@/db/connection"
import { isOperator, listUsersWithSquads } from "@/db/squads"
import { readAuthEnv } from "@/lib/auth-env"
import { requireUser } from "@/lib/session"
import { CreatorToggle } from "./creator-toggle"
import { SectionHeading } from "@/components/atoms/section-heading"

async function UserList() {
  const currentUser = await requireUser()
  const operatorEmail = readAuthEnv().OPERATOR_EMAIL
  if (!isOperator(currentUser, operatorEmail)) notFound()
  const { sqlite, db } = openDatabase()
  const adminUsers = listUsersWithSquads(db)
  sqlite.close()
  return (
    <ul className="space-y-2">
      {adminUsers.map((adminUser) => (
        <li key={adminUser.id} className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 rounded-lg border border-border bg-muted/30 p-4">
          <div className="min-w-0">
            <p className="truncate font-display font-semibold">{adminUser.name}</p>
            <p className="truncate text-sm text-muted-foreground">{adminUser.email}</p>
            <p className="mt-1 text-sm">
              {adminUser.squads.length === 0 ? <span className="text-muted-foreground">No Squads</span> : adminUser.squads.map((squad) => `${squad.name} (${squad.role})`).join(", ")}
            </p>
          </div>
          {isOperator(adminUser, operatorEmail)
            ? <span className="rounded-full bg-primary/15 px-2 py-0.5 text-xs text-primary">Operator, always allowed</span>
            : <CreatorToggle userId={adminUser.id} userName={adminUser.name} canCreateSquads={adminUser.canCreateSquads} />}
        </li>
      ))}
    </ul>
  )
}

export default function AdminPage() {
  return (
    <div className="p-6">
      <SectionHeading as="h1" className="mb-1">Users</SectionHeading>
      <p className="mb-4 text-sm text-muted-foreground">Only Creators can create Squads. The Operator is always one.</p>
      <Suspense fallback={<LoadingBox className="h-24" />}>
        <UserList />
      </Suspense>
    </div>
  )
}
