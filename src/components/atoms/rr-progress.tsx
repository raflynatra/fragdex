import { rankColour } from "@/lib/rank-colour"

/** Bar fill percentage: RR clamped to 0-100 (Immortal/Radiant RR can exceed 100). */
export function rrBarPercent(rr: number) {
  return Math.min(Math.max(rr, 0), 100)
}

/** RR in the rank colour with a glow; the bar is clamped, the number is the real RR. */
export function RrProgress({ rr, tierColour }: { rr: number; tierColour: string | null }) {
  const colour = rankColour(tierColour)
  const barPercent = rrBarPercent(rr)
  return (
    <div className="flex items-center gap-2" role="meter" aria-label="RR" aria-valuenow={rr} aria-valuemin={0} aria-valuemax={Math.max(rr, 100)}>
      <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-muted">
        <div className="h-full rounded-full" style={{ width: `${barPercent}%`, background: colour, boxShadow: `0 0 8px ${colour}` }} />
      </div>
      <span className="font-mono text-xs text-muted-foreground">{rr} RR</span>
    </div>
  )
}
