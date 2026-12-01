import { rankColour } from "@/lib/rank-colour"

/** RR within the current tier (0-100), in the rank colour with a glow. */
export function RrProgress({ rr, tierId }: { rr: number; tierId: number }) {
  const colour = rankColour(tierId)
  const clampedRr = Math.min(Math.max(rr, 0), 100)
  return (
    <div className="flex items-center gap-2" role="meter" aria-label="RR" aria-valuenow={clampedRr} aria-valuemin={0} aria-valuemax={100}>
      <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-muted">
        <div className="h-full rounded-full" style={{ width: `${clampedRr}%`, background: colour, boxShadow: `0 0 8px ${colour}` }} />
      </div>
      <span className="font-mono text-xs text-muted-foreground">{clampedRr} RR</span>
    </div>
  )
}
