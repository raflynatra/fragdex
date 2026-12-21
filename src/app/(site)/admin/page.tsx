import { getSyncHealth, listAdminSquads, listFailedJobs } from "@/db/admin-health"
import { Suspense } from "react"
import { notFound } from "next/navigation"
import { TabNav } from "@/components/layout/tab-nav"
import { SectionHeading } from "@/components/atoms/section-heading"
import { RolePill, StatusPill } from "@/components/atoms/pills"
import { DataTable, type Column } from "@/components/data-table/data-table"
import { LoadingBox } from "@/components/layout/state-box"
import { openDatabase } from "@/db/connection"
import { isOperator, listUsersWithSquads, type AdminUser } from "@/db/squads"
import { currentTimeMs } from "@/lib/directory"
import { findNeedsAttention } from "@/lib/admin-attention"
import { readAuthEnv } from "@/lib/auth-env"
import { requireUser } from "@/lib/session"
import { CreatorToggle } from "./creator-toggle"
import { NeedsAttentionBanner } from "./needs-attention-banner"
import { SquadsTable } from "./squads-table"
import { SyncHealthPanel } from "./sync-health"

function UsersTable({ adminUsers, operatorEmail }: { adminUsers: AdminUser[]; operatorEmail: string }) {
  const columns: Column<AdminUser>[] = [
    {
      key: "user", label: "User", priority: 1,
      cell: (adminUser) => (
        <>
          <p className="truncate font-display font-semibold">{adminUser.name}</p>
          <p className="break-all text-xs text-muted-foreground">{adminUser.email}</p>
        </>
      ),
    },
    {
      key: "creator", label: "Can create Squads", priority: 1, width: "w-28 sm:w-44",
      cell: (adminUser) => isOperator(adminUser, operatorEmail)
        ? <StatusPill tone="active" hasDot={false}>Operator, always</StatusPill>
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

const ADMIN_TAB_KEYS = ["users", "squads", "sync-health"] as const

async function AdminContent({ searchParams }: Pick<PageProps<"/admin">, "searchParams">) {
  const { tab: rawTab } = await searchParams
  const activeTab = ADMIN_TAB_KEYS.find((tabKey) => tabKey === rawTab) ?? "users" // unknown falls back to Users
  const currentUser = await requireUser()
  const operatorEmail = readAuthEnv().OPERATOR_EMAIL
  if (!isOperator(currentUser, operatorEmail)) notFound()
  const { sqlite, db } = openDatabase()
  const adminUsers = listUsersWithSquads(db)
  const nowMs = currentTimeMs()
  const adminSquads = listAdminSquads(db)
  const health = getSyncHealth(db, nowMs)
  const attention = findNeedsAttention(adminSquads.map((adminSquad) => ({ id: adminSquad.id, name: adminSquad.name, keyStatus: adminSquad.key?.status ?? null })), listFailedJobs(db, nowMs))
  sqlite.close()
  const flaggedSquads = adminSquads.filter((adminSquad) => attention.reasonsBySquadId.has(adminSquad.id))
  return (
    <>
      <NeedsAttentionBanner flaggedSquads={flaggedSquads} reasonsBySquadId={attention.reasonsBySquadId} unattributedFailureCount={attention.unattributedFailureCount} />
      <TabNav ariaLabel="Admin sections" activeKey={activeTab} items={[
        { key: "users", label: "Users", href: "/admin?tab=users", count: adminUsers.length },
        { key: "squads", label: "Squads", href: "/admin?tab=squads", count: adminSquads.length, isFlagged: attention.isSquadsTabFlagged },
        // The count is the failed jobs of the last 24 h: bounded, and it matches the red figure inside the tab.
        { key: "sync-health", label: "Sync health", href: "/admin?tab=sync-health", count: health.failedCount, isFlagged: attention.isHealthTabFlagged },
      ]} />
      <div className="mt-4">
        {activeTab === "users" && <UsersTable adminUsers={adminUsers} operatorEmail={operatorEmail} />}
        {activeTab === "squads" && <SquadsTable adminSquads={adminSquads} reasonsBySquadId={attention.reasonsBySquadId} />}
        {activeTab === "sync-health" && <SyncHealthPanel health={health} unattributedFailureCount={attention.unattributedFailureCount} nowMs={nowMs} />}
      </div>

    </>
  )
}

export default function AdminPage({ searchParams }: PageProps<"/admin">) {
  return (
    <div className="px-4 py-6 sm:px-6">
      <SectionHeading as="h1" className="mb-1">Admin</SectionHeading>
      <p className="mb-4 text-sm text-muted-foreground">Only Creators can create Squads. The Operator is always one.</p>
      <Suspense fallback={<LoadingBox className="h-24" />}>
        <AdminContent searchParams={searchParams} />
      </Suspense>
    </div>
  )
}
