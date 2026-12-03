import type { RoundImpactStats } from "@/db/profile-stats"

/** Overview round impact strip: First Bloods, Clutches won and 3K/4K/5K Rounds. */
export function RoundImpactStrip({ stats }: { stats: RoundImpactStats }) {
  const { threeK, fourK, fiveK } = stats.multiKills
  const items = [
    { label: "First Bloods", value: stats.firstBloods },
    { label: "Clutches won", value: stats.clutchesWon, detail: `of ${stats.clutchesPlayed} played` },
    { label: "Multi-kills", value: threeK + fourK + fiveK, detail: `3K ${threeK} · 4K ${fourK} · 5K ${fiveK}` },
  ]
  return (
    <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
      {items.map(({ label, value, detail }) => (
        <div key={label} className="rounded-lg border border-border bg-muted/30 p-4">
          <p className="text-xs uppercase tracking-wide text-muted-foreground">{label}</p>
          <p className="mt-1 font-display text-3xl font-semibold tabular-nums">{value}</p>
          {detail && <p className="mt-1 text-xs tabular-nums text-muted-foreground">{detail}</p>}
        </div>
      ))}
    </div>
  )
}
