import type { AdminSquad } from "@/db/admin-health"

/** Sits above the tabs. Red like every error banner (design system); renders nothing when all is well. */
export function NeedsAttentionBanner({ flaggedSquads, reasonsBySquadId, unattributedFailureCount }: { flaggedSquads: AdminSquad[]; reasonsBySquadId: Map<number, string[]>; unattributedFailureCount: number }) {
  if (flaggedSquads.length === 0 && unattributedFailureCount === 0) return null
  return (
    <section aria-label="Needs attention" className="mb-4 rounded-lg border border-destructive/40 bg-destructive/10 px-4 py-3 text-sm">
      <p className="flex items-center gap-2 font-display font-semibold text-destructive"><span aria-hidden className="size-2 rounded-full bg-destructive" />Needs attention</p>
      <ul className="mt-1 space-y-0.5">
        {flaggedSquads.map((adminSquad) => <li key={adminSquad.id}><span className="font-semibold">{adminSquad.name}</span>: {reasonsBySquadId.get(adminSquad.id)!.join(", ")}</li>)}
        {unattributedFailureCount > 0 && <li>{unattributedFailureCount} failed {unattributedFailureCount === 1 ? "job" : "jobs"} in the last 24 h with no Squad (see Sync health)</li>}
      </ul>
    </section>
  )
}
