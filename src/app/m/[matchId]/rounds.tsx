/* eslint-disable @next/next/no-img-element -- weapon art is a remote kill-stream icon of arbitrary size */
import Link from "next/link"
import { cn } from "cn"
import type { MatchRounds, RoundEndType, TeamBuy } from "@/db/match-rounds"

const END_ICON: Record<RoundEndType, { symbol: string; label: string }> = {
  Elimination: { symbol: "☠", label: "Elimination" },
  Defuse: { symbol: "✂", label: "Spike defused" },
  Detonate: { symbol: "✹", label: "Spike detonated" },
  Timer: { symbol: "⏱", label: "Timer expired" },
  Surrendered: { symbol: "⚑", label: "Surrendered" },
  Unknown: { symbol: "?", label: "Unknown" },
}
const SWAP_BEFORE_ROUND = 13

const formatClock = (timeMs: number) => `${Math.floor(timeMs / 60000)}:${String(Math.floor((timeMs % 60000) / 1000)).padStart(2, "0")}`

function Buy({ label, buy }: { label: string; buy: TeamBuy }) {
  return (
    <p className="text-sm">
      <span className="text-muted-foreground">{label}: </span>
      {buy.loadout === null ? "No data" : <span className="font-mono">{Math.round(buy.loadout)} ({buy.buyType})</span>}
    </p>
  )
}

export function MatchRoundsTab({ matchId, rounds }: { matchId: string; rounds: MatchRounds }) {
  const { strip, selected } = rounds
  if (!selected) return <p className="rounded-lg border border-border p-6 text-muted-foreground">No Round data for this Match.</p>
  const end = END_ICON[selected.endType]
  return (
    <div className="space-y-4">
      <ol aria-label="Rounds" className="flex flex-wrap items-center gap-1">
        {strip.map((stripRound) => (
          <li key={stripRound.roundNo} className="flex items-center gap-1">
            {stripRound.roundNo === SWAP_BEFORE_ROUND && <span className="px-1 text-xs text-muted-foreground">Swap</span>}
            <Link
              href={`/m/${matchId}?tab=rounds&round=${stripRound.roundNo}`}
              aria-current={stripRound.roundNo === selected.roundNo ? "true" : undefined}
              aria-label={`Round ${stripRound.roundNo}: ${END_ICON[stripRound.endType].label}, ${stripRound.squadWon ? "won" : "lost"}`}
              title={`Round ${stripRound.roundNo}: ${END_ICON[stripRound.endType].label}`}
              className={cn(
                "flex size-8 items-center justify-center rounded border text-sm",
                stripRound.squadWon ? "border-win text-win" : "border-loss text-loss",
                stripRound.roundNo === selected.roundNo && "bg-muted ring-2 ring-primary",
              )}
            >
              <span aria-hidden="true">{END_ICON[stripRound.endType].symbol}</span>
            </Link>
          </li>
        ))}
      </ol>
      <ul className="flex flex-wrap gap-3 text-xs text-muted-foreground">
        {Object.values(END_ICON).filter((icon) => icon.label !== "Unknown").map((icon) => <li key={icon.label}><span aria-hidden="true">{icon.symbol}</span> {icon.label}</li>)}
      </ul>
      <section className="space-y-3 rounded-lg border border-border bg-card p-4">
        <h2 className={cn("font-display text-lg font-semibold", selected.squadWon ? "text-win" : "text-loss")}>
          Round {selected.roundNo} · {selected.squadWon ? "Won" : "Lost"} <span className="font-mono">{selected.scoreAfter[0]}-{selected.scoreAfter[1]}</span>
        </h2>
        <p className="text-sm"><span aria-hidden="true">{end.symbol}</span> {end.label}
          {selected.plantSite && ` · Planted on ${selected.plantSite}${selected.plantMs !== null ? ` at ${formatClock(selected.plantMs)}` : ""}`}
          {selected.defuseMs !== null && ` · Defused at ${formatClock(selected.defuseMs)}`}
        </p>
        <Buy label="Squad buy" buy={selected.squadBuy} />
        <Buy label="Enemy buy" buy={selected.enemyBuy} />
        <h3 className="font-display font-semibold uppercase tracking-wider">Kill feed</h3>
        {selected.kills.length === 0 ? (
          <p className="text-sm text-muted-foreground">No kills recorded for this Round.</p>
        ) : (
          <ol className="space-y-1 text-sm">
            {selected.kills.map((kill, index) => (
              <li key={index} className="flex flex-wrap items-center gap-2">
                <span className="font-mono text-muted-foreground">{formatClock(kill.timeMs)}</span>
                <span>{kill.killer ?? "Unknown"}</span>
                {kill.weaponImageUrl
                  ? <img src={kill.weaponImageUrl} alt={kill.weaponName ?? "Weapon"} className="h-5" />
                  : <span className="text-muted-foreground">[{kill.weaponName ?? "Unknown weapon"}]</span>}
                <span>{kill.victim ?? "Unknown"}</span>
                {kill.assistants.length > 0 && <span className="text-xs text-muted-foreground">assisted by {kill.assistants.join(", ")}</span>}
              </li>
            ))}
          </ol>
        )}
      </section>
    </div>
  )
}
