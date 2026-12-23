import { TriangleAlert } from "lucide-react"
import type { AdminSquad } from "@/db/admin-health"

/** Sits above the tabs. Red like every error banner (design system); renders nothing when all is well. */
export function NeedsAttentionBanner({ flaggedSquads, reasonsBySquadId, unattributedFailureCount }: { flaggedSquads: AdminSquad[]; reasonsBySquadId: Map<number, string[]>; unattributedFailureCount: number }) {
  if (flaggedSquads.length === 0 && unattributedFailureCount === 0) return null
  const itemCount = flaggedSquads.length + (unattributedFailureCount > 0 ? 1 : 0)
  return (
    <section aria-label="Needs attention" className="mb-4 rounded-lg border border-destructive/40 bg-destructive/10 px-4 py-3 text-sm">
      <p className="flex items-center gap-2 font-semibold"><TriangleAlert aria-hidden className="size-4 shrink-0 text-destructive" />Needs attention ({itemCount})</p>
      <ul className="mt-1 list-disc space-y-0.5 pl-10 wrap-anywhere">
        {flaggedSquads.map((adminSquad) => <li key={adminSquad.id}><span className="font-semibold">{adminSquad.name}</span>: {reasonsBySquadId.get(adminSquad.id)!.join(", ")}</li>)}
        {unattributedFailureCount > 0 && <li>{unattributedFailureCount} failed {unattributedFailureCount === 1 ? "job" : "jobs"} in the last 24 h with no Squad (see Sync health)</li>}
      </ul>
    </section>
  )
}
