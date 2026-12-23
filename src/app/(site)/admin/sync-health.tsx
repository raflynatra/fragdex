import { StatusPill } from "@/components/atoms/pills"
import { DataTable, type Column } from "@/components/data-table/data-table"
import { EmptyBox } from "@/components/layout/state-box"
import type { AdminJob, SyncHealth } from "@/db/admin-health"
import { formatAgo, kindLabel } from "@/lib/sync-chip"

const jobTones = { done: "good", failed: "bad", running: "active", pending: "neutral" } as const

function Figure({ label, value, isBad }: { label: string; value: string | number; isBad?: boolean }) {
  return (
    <div className="rounded-lg border border-border bg-card px-3 py-2.5">
      <p className={isBad ? "font-mono text-lg font-semibold text-destructive" : "font-mono text-lg font-semibold"}>{value}</p>
      <p className="text-xs text-muted-foreground">{label}</p>
    </div>
  )
}

/** Read-only: the last good sync, queue sizes, the last 24 h outcomes and the newest jobs across every Squad. */
export function SyncHealthPanel({ health, unattributedFailureCount, nowMs }: { health: SyncHealth; unattributedFailureCount: number; nowMs: number }) {
  const columns: Column<AdminJob>[] = [
    { key: "job", label: "Job", priority: 1, cell: (job) => <><p className="truncate font-display font-semibold">{kindLabel(job.kind)}</p>{job.error && <p className="break-words text-xs text-destructive">{job.error}</p>}</> },
    { key: "status", label: "Status", priority: 1, width: "w-24", cell: (job) => <StatusPill tone={jobTones[job.status]}>{job.status}</StatusPill> },
    { key: "squad", label: "Squad", priority: 2, width: "w-32 lg:w-44", cell: (job) => job.squadName ?? <span className="text-muted-foreground">All Squads</span> },
    { key: "time", label: "Time", priority: 2, width: "w-24", cell: (job) => <span className="whitespace-nowrap font-mono">{formatAgo(job.at, nowMs)}</span> },
  ]
  return (
    <div className="space-y-4">
      <p className="text-sm">Last successful sync: <span className="font-semibold">{health.lastSyncedAt == null ? "none yet" : formatAgo(health.lastSyncedAt, nowMs)}</span></p>
      {unattributedFailureCount > 0 && <p className="text-sm text-destructive">{unattributedFailureCount} failed {unattributedFailureCount === 1 ? "job" : "jobs"} in the last 24 h {unattributedFailureCount === 1 ? "belongs" : "belong"} to no Squad.</p>}
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
        <Figure label="Pending" value={health.pendingCount} />
        <Figure label="Running" value={health.runningCount} />
        <Figure label="Failed, last 24 h" value={health.failedCount} isBad={health.failedCount > 0} />
        <Figure label="Done, last 24 h" value={health.doneCount} />
      </div>
      {health.recentJobs.length === 0
        ? <EmptyBox message="No jobs yet." hint="Jobs show here once a sync is queued." />
        : <DataTable label="Recent jobs" columns={columns} rows={health.recentJobs} rowKey={(job) => String(job.id)} rowLabel={(job) => `${kindLabel(job.kind)} ${job.status}`} />}
    </div>
  )
}
