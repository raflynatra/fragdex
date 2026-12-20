import { count } from "drizzle-orm"
import { Suspense } from "react"
import { notFound } from "next/navigation"
import { SectionHeading } from "@/components/atoms/section-heading"
import { RolePill, StatusPill } from "@/components/atoms/pills"
import { DataTable, type Column } from "@/components/data-table/data-table"
import { EmptyBox, LoadingBox } from "@/components/layout/state-box"
import { openDatabase } from "@/db/connection"
import { squads, syncJobs } from "@/db/schema"
import { isOperator, listUsersWithSquads, type AdminUser } from "@/db/squads"
import { readAuthEnv } from "@/lib/auth-env"
import { requireUser } from "@/lib/session"
import { AdminTabs } from "./admin-tabs"
import { CreatorToggle } from "./creator-toggle"

function UsersTable({ adminUsers, operatorEmail }: { adminUsers: AdminUser[]; operatorEmail: string }) {
  const columns: Column<AdminUser>[] = [
    {
      key: "user", label: "User", priority: 1,
      cell: (adminUser) => (
        <>
          <p className="truncate font-display font-semibold">{adminUser.name}</p>
          <p className="truncate text-xs text-muted-foreground" title={adminUser.email}>{adminUser.email}</p>
        </>
      ),
    },
    {
      key: "creator", label: "Can create Squads", priority: 1, width: "w-36 sm:w-44",
      cell: (adminUser) => isOperator(adminUser, operatorEmail)
        ? <StatusPill tone="active">Operator, always</StatusPill>
        : <CreatorToggle userId={adminUser.id} userName={adminUser.name} canCreateSquads={adminUser.canCreateSquads} />,
    },
    {
      key: "squads", label: "Squads", priority: 2, width: "w-48 xl:w-72",
      cell: (adminUser) => adminUser.squads.length === 0
        ? <span className="text-muted-foreground">No Squads</span>
        : <span className="flex flex-wrap gap-x-2 gap-y-1 font-sans">{adminUser.squads.map((squad) => <span key={squad.slug} className="inline-flex items-center gap-1">{squad.name} <RolePill role={squad.role} /></span>)}</span>,
    },
  ]
  return (
    <DataTable
      label="Users" columns={columns} rows={adminUsers} rowKey={(adminUser) => adminUser.id} rowLabel={(adminUser) => adminUser.name}
      panelHeading={(adminUser) => <>{adminUser.name}<span className="block text-xs font-normal text-muted-foreground">{adminUser.email}</span></>}
    />
  )
}

async function AdminContent() {
  const currentUser = await requireUser()
  const operatorEmail = readAuthEnv().OPERATOR_EMAIL
  if (!isOperator(currentUser, operatorEmail)) notFound()
  const { sqlite, db } = openDatabase()
  const adminUsers = listUsersWithSquads(db)
  const squadCount = db.select({ total: count() }).from(squads).get()!.total
  const jobCount = db.select({ total: count() }).from(syncJobs).get()!.total
  sqlite.close()
  return (
    <AdminTabs tabs={[
      { key: "users", label: "Users", count: adminUsers.length, content: <UsersTable adminUsers={adminUsers} operatorEmail={operatorEmail} /> },
      // #217 fills these two.
      { key: "squads", label: "Squads", count: squadCount, content: <EmptyBox message="Squads are listed here soon." /> },
      { key: "health", label: "Sync health", count: jobCount, content: <EmptyBox message="Sync health is shown here soon." /> },
    ]} />
  )
}

export default function AdminPage() {
  return (
    <div className="px-4 py-6 sm:px-6">
      <SectionHeading as="h1" className="mb-1">Admin</SectionHeading>
      <p className="mb-4 text-sm text-muted-foreground">Only Creators can create Squads. The Operator is always one.</p>
      <Suspense fallback={<LoadingBox className="h-24" />}>
        <AdminContent />
      </Suspense>
    </div>
  )
}
