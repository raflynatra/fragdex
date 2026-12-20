/* eslint-disable @next/next/no-img-element -- weapon art is a remote kill-stream icon of arbitrary size */
import Link from "next/link"
import { Bomb, Flag, HelpCircle, Scissors, Skull, Timer, type LucideIcon } from "lucide-react"
import { cn } from "cn"
import { AgentIcon } from "@/components/atoms/agent-icon"
import type { MatchRounds, RoundEndType, TeamBuy } from "@/db/match-rounds"
import type { AgentInfo } from "./scoreboard"
import { SectionHeading } from "@/components/atoms/section-heading"

const END_ICON: Record<RoundEndType, { Icon: LucideIcon; label: string }> = {
  Elimination: { Icon: Skull, label: "Elimination" },
  Defuse: { Icon: Scissors, label: "Spike defused" },
  Detonate: { Icon: Bomb, label: "Spike detonated" },
  Timer: { Icon: Timer, label: "Time expired" },
  Surrendered: { Icon: Flag, label: "Surrendered" },
  Unknown: { Icon: HelpCircle, label: "Unknown" },
}

const formatClock = (timeMs: number) => `${Math.floor(timeMs / 60000)}:${String(Math.floor((timeMs % 60000) / 1000)).padStart(2, "0")}`
const formatMoney = (value: number) => Math.round(value).toLocaleString("en-US")
const wonClasses = (squadWon: boolean) => (squadWon ? "border-win/40 bg-win/10 text-win" : "border-loss/40 bg-loss/10 text-loss")

function BuyTile({ label, labelColour, buy }: { label: string; labelColour: string; buy: TeamBuy }) {
  return (
    <div className="rounded-md bg-muted/40 px-3 py-2">
      <p className={cn("text-xs font-medium uppercase tracking-wider", labelColour)}>{label}{buy.buyType && ` · ${buy.buyType === "Half" ? "Half buy" : buy.buyType}`}</p>
      {buy.loadout === null ? (
        <p className="text-sm text-muted-foreground">No data</p>
      ) : (
        <p className="text-sm text-muted-foreground">
          <span className="font-mono font-semibold text-foreground">{formatMoney(buy.loadout)}</span> loadout
          {buy.bankAfter !== null && <> · <span className="font-mono">{formatMoney(buy.bankAfter)}</span> avg bank after</>}
        </p>
      )}
    </div>
  )
}

function KillName({ name, isTracked }: { name: string | null; isTracked: boolean }) {
  return <span title={name ?? undefined} className={cn("truncate font-medium", isTracked && "text-primary")}>{name ?? "Unknown"}</span>
}

export function MatchRoundsTab({ matchBase, rounds, agents }: { matchBase: string; rounds: MatchRounds; agents: Map<string, AgentInfo> }) {
  const { strip, selected } = rounds
  if (!selected) return <p className="rounded-lg border border-border p-6 text-muted-foreground">No Round data for this Match.</p>
  const SelectedEndIcon = END_ICON[selected.endType].Icon
  const agentIcon = (agentId: string | null) => {
    const agent = agentId ? agents.get(agentId) : undefined
    return <AgentIcon iconUrl={agent?.iconUrl ?? null} name={agent?.name ?? "Unknown agent"} size="sm" />
  }
  return (
    <div className="space-y-4">
      <section className="space-y-3 rounded-lg border border-border bg-card p-4">
        <ol aria-label="Rounds" className="flex flex-wrap items-start gap-x-2 gap-y-3">
          {strip.map((stripRound) => {
            const { Icon, label } = END_ICON[stripRound.endType]
            const isSelected = stripRound.roundNo === selected.roundNo
            return (
              <li key={stripRound.roundNo} className="flex items-start gap-2">
                {stripRound.swapBefore && (
                  <span className="flex h-9 rotate-180 items-center border-r border-border pr-2 text-[10px] uppercase tracking-widest text-muted-foreground [writing-mode:vertical-rl]">Swap</span>
                )}
                <Link
                  href={`${matchBase}?tab=rounds&round=${stripRound.roundNo}`}
                  aria-current={isSelected ? "true" : undefined}
                  aria-label={`Round ${stripRound.roundNo}: ${label}, ${stripRound.squadWon ? "won" : "lost"}`}
                  title={`Round ${stripRound.roundNo}: ${label}`}
                  className={cn("flex w-9 flex-col items-center gap-1 rounded-md py-1 text-xs text-muted-foreground", isSelected && "bg-primary/10 ring-2 ring-primary")}
                >
                  <span className={cn("flex size-7 items-center justify-center rounded-md border", wonClasses(stripRound.squadWon))}>
                    <Icon aria-hidden className="size-4" />
                  </span>
                  <span className="font-mono">{stripRound.roundNo}</span>
                </Link>
              </li>
            )
          })}
        </ol>
        <ul className="flex flex-wrap gap-4 text-xs text-muted-foreground">
          {Object.values(END_ICON).filter((endIcon) => endIcon.label !== "Unknown").map(({ Icon, label }) => (
            <li key={label} className="inline-flex items-center gap-1.5"><Icon aria-hidden className="size-3.5" />{label}</li>
          ))}
        </ul>
      </section>
      <section className="space-y-4 rounded-lg border border-border bg-card p-4">
        <div className="flex items-center gap-3">
          <span className={cn("flex size-11 shrink-0 items-center justify-center rounded-md border", wonClasses(selected.squadWon))}>
            <SelectedEndIcon aria-hidden className="size-5" />
          </span>
          <div className="min-w-0 flex-1">
            <SectionHeading as="h2">
              Round {selected.roundNo} · <span className={selected.squadWon ? "text-win" : "text-loss"}>{selected.squadWon ? "Won" : "Lost"}</span>
            </SectionHeading>
            <p className="text-sm text-muted-foreground">
              {selected.squadSide && `You were on ${selected.squadSide.toLowerCase()} · `}{END_ICON[selected.endType].label}
              {selected.plantSite && ` · spike planted on ${selected.plantSite}${selected.plantMs !== null ? ` at ${formatClock(selected.plantMs)}` : ""}`}
              {selected.defuseMs !== null && ` · defused at ${formatClock(selected.defuseMs)}`}
            </p>
          </div>
          <p className="font-display text-2xl font-bold" aria-label={`Score after Round ${selected.roundNo}: ${selected.scoreAfter[0]} to ${selected.scoreAfter[1]}`}>
            <span className="text-primary">{selected.scoreAfter[0]}</span> : <span className="text-slate-400">{selected.scoreAfter[1]}</span>
          </p>
        </div>
        <div className="grid gap-3 sm:grid-cols-2">
          <BuyTile label="Your team" labelColour="text-primary" buy={selected.squadBuy} />
          <BuyTile label="Enemy" labelColour="text-slate-400" buy={selected.enemyBuy} />
        </div>
        <SectionHeading as="h3" className="text-sm">Kill feed</SectionHeading>
        {selected.kills.length === 0 ? (
          <p className="text-sm text-muted-foreground">No kills recorded for this Round.</p>
        ) : (
          <ol className="space-y-1.5 text-sm">
            {selected.kills.map((kill, index) => (
              <li key={index} className={cn("grid grid-cols-[2.5rem_minmax(0,1fr)_auto] items-center gap-x-2 gap-y-1 sm:grid-cols-[3rem_minmax(0,1fr)_auto_minmax(0,1fr)] sm:gap-3 rounded-md border-l-2 bg-muted/40 px-3 py-2", kill.killerIsSquadTeam ? "border-primary" : "border-slate-400")}>
                <span className="row-span-2 font-mono text-xs text-muted-foreground sm:row-span-1">{formatClock(kill.timeMs)}</span>
                <span className="col-start-2 row-start-1 flex min-w-0 items-center gap-2 sm:col-auto sm:row-auto sm:justify-end">
                  <KillName name={kill.killer} isTracked={kill.killerIsTracked} />
                  {agentIcon(kill.killerAgentId)}
                </span>
                <span className="col-start-3 row-span-2 row-start-1 flex min-w-12 max-w-28 justify-center sm:col-auto sm:row-auto sm:row-span-1">
                  {kill.weaponImageUrl
                    ? <img src={kill.weaponImageUrl} alt={kill.weaponName ?? "Weapon"} className="h-6 max-w-full object-contain" />
                    : <span className="text-xs text-muted-foreground">[{kill.weaponName ?? "Unknown weapon"}]</span>}
                </span>
                <span className="col-start-2 row-start-2 flex min-w-0 items-center gap-2 sm:col-auto sm:row-auto">
                  {agentIcon(kill.victimAgentId)}
                  <KillName name={kill.victim} isTracked={kill.victimIsTracked} />
                </span>
                {kill.assistants.length > 0 && (
                  <span className="col-start-2 col-end-4 truncate sm:col-end-5 text-xs text-muted-foreground">Assists: {kill.assistants.join(", ")}</span>
                )}
              </li>
            ))}
          </ol>
        )}
      </section>
    </div>
  )
}
