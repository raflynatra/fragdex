/* eslint-disable @next/next/no-img-element -- hot-linked valorant-api art */
import Link from "next/link"
import { Bomb, Crown, Flag, HelpCircle, Scissors, Skull, Timer, type LucideIcon } from "lucide-react"
import { cn } from "cn"
import { AgentIcon } from "@/components/atoms/agent-icon"
import { RankEmblem } from "@/components/atoms/rank-emblem"
import { BUY_TYPES } from "@/db/match-economy"
import type { MatchDetailPlayer, MatchDetailTeam } from "@/db/match-detail"
import type { RoundEndType, TeamBuy } from "@/db/match-rounds"
import { MODE_LABELS } from "@/db/modes"
import { currentTimeMs, isToday } from "@/lib/directory"
import { formatAcs, formatKd } from "@/lib/format-stat"
import type { MatchProto, RankInfo } from "./data"

export const NO_VALUE = "—"
export const fmt = (value: number | null) => (value === null ? NO_VALUE : value.toFixed(0))
export const fmtPercent = (value: number | null) => (value === null ? NO_VALUE : `${Math.round(value)}%`)
export const fmtSigned = (value: number) => `${value > 0 ? "+" : ""}${value}`
export const shortName = (riotId: string) => riotId.split("#")[0]

export function resultOf(proto: MatchProto) {
  const [squadTeam, enemyTeam] = proto.match.teams
  const isDraw = !squadTeam.won && !enemyTeam.won
  return { squadTeam, enemyTeam, word: isDraw ? "Draw" : squadTeam.won ? "Victory" : "Defeat", colour: isDraw ? "text-draw" : squadTeam.won ? "text-win" : "text-loss" }
}

/** "Yesterday 21:40 · 38 min": one time reference (the audit found "Yesterday · 22h ago" says it twice). */
export function metaLine(proto: MatchProto) {
  const { match } = proto
  const nowMs = currentTimeMs()
  const day = isToday(match.startedAt, nowMs) ? "Today" : isToday(match.startedAt + 86_400_000, nowMs) ? "Yesterday" : new Date(match.startedAt).toLocaleDateString("en-GB")
  const clock = new Date(match.startedAt).toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" })
  const length = match.lengthMs === null ? null : `${Math.round(match.lengthMs / 60000)} min`
  return [MODE_LABELS[match.queueId] ?? match.queueId, `${day} ${clock}`, length].filter(Boolean).join(" · ")
}

export const mapBackground = (proto: MatchProto, direction = "to right") =>
  proto.mapImageUrl ? { backgroundImage: `linear-gradient(${direction}, rgb(10 14 20 / 0.95), rgb(10 14 20 / 0.62)), url(${proto.mapImageUrl})` } : undefined

export function ExcludedNote({ proto }: { proto: MatchProto }) {
  return proto.match.isExcluded ? <p role="note" className="mt-2 inline-block rounded border border-border px-2 py-0.5 text-xs">Excluded from stats</p> : null
}

/** "[emblem] Gold 2" for a Team's average rank; fixed width so it never breaks across 3-4 lines (audit mobile 11). */
export function TeamRank({ team, tiers, size = 24 }: { team: MatchDetailTeam; tiers: Map<number, RankInfo>; size?: number }) {
  const tier = team.averageTierId === null ? null : tiers.get(team.averageTierId)
  return (
    <span className="inline-flex items-center gap-1.5 whitespace-nowrap">
      {tier && <RankEmblem iconUrl={tier.iconUrl} name={tier.name ?? "Rank"} size={size} />}
      <span className="text-sm text-muted-foreground">{tier?.name ?? "Unranked"}</span>
    </span>
  )
}

export function lobbyOf(proto: MatchProto) {
  const [squadTeam, enemyTeam] = proto.match.teams
  return [...squadTeam.players, ...enemyTeam.players].sort((first, second) => (second.acs ?? -1) - (first.acs ?? -1))
}

export function squadRr(proto: MatchProto) {
  const known = proto.match.squad.map((player) => player.rrChange).filter((rr): rr is number => rr !== null)
  return known.length ? known.reduce((sum, rr) => sum + rr, 0) : null
}

export const RrChip = ({ rr, className }: { rr: number | null; className?: string }) =>
  rr === null ? null : <span className={cn("font-mono text-sm font-semibold", rr < 0 ? "text-loss" : "text-win", className)}>{fmtSigned(rr)} RR</span>

/** Match MVP crown (amber is reserved for MVP/Awards) and a muted crown for Team MVP; icons, so long names are not crowded (audit 6). */
export function MvpMarks({ player }: { player: MatchDetailPlayer }) {
  return (
    <>
      {player.isMatchMvp && <Crown aria-label="Match MVP" role="img" className="size-3.5 shrink-0 text-amber-400" />}
      {!player.isMatchMvp && player.isTeamMvp && <Crown aria-label="Team MVP" role="img" className="size-3.5 shrink-0 text-muted-foreground" />}
    </>
  )
}

export function PlayerName({ proto, player, className }: { proto: MatchProto; player: MatchDetailPlayer; className?: string }) {
  const agent = player.agentId ? proto.agents.get(player.agentId) : undefined
  return (
    <span className={cn("flex min-w-0 items-center gap-2", className)}>
      <AgentIcon iconUrl={agent?.iconUrl ?? null} name={agent?.name ?? "Unknown agent"} />
      <span className="min-w-0">
        <span className="flex items-center gap-1">
          <span title={player.riotId} className={cn("truncate font-medium", player.isTracked && "text-primary")}>{shortName(player.riotId)}</span>
          <MvpMarks player={player} />
        </span>
        <span className="block truncate text-xs text-muted-foreground">{agent?.name ?? "Unknown agent"}</span>
      </span>
    </span>
  )
}

const COLUMNS = ["ACS", "K", "D", "A", "+/-", "K/D", "ADR", "HS%", "PS", "FB", "FD", "MK"] as const
export const COLUMN_GUIDE = "ACS average combat score · +/- kills minus deaths · ADR average damage per round · HS% headshot rate · PS Performance Score · FB first bloods · FD first deaths · MK rounds with 3+ kills"
export const playerCells = (player: MatchDetailPlayer): (string | number)[] => [
  formatAcs(player.acs), player.kills, player.deaths, player.assists, fmtSigned(player.plusMinus), formatKd(player.kd), fmt(player.adr),
  fmtPercent(player.hsPercent), fmt(player.performanceScore), player.firstBloods, player.firstDeaths, player.multiKills,
]
export const TRACKED_BG = "bg-[color-mix(in_srgb,var(--primary)_12%,var(--card))]"

/** Variant A scoreboard table: the Player column is sticky and ACS comes first, so a phone shows name + ACS + K/D/A before any sideways scroll (audit mobile 12). */
export function ScoreTable({ proto, team, label, labelColour }: { proto: MatchProto; team: MatchDetailTeam; label: string; labelColour: string }) {
  return (
    <section aria-label={label} className="overflow-x-auto rounded-lg border border-border bg-card">
      <table className="w-full min-w-[44rem] border-separate border-spacing-0 text-sm">
        <thead>
          <tr className="text-xs uppercase tracking-wider text-muted-foreground">
            <th scope="col" className="sticky left-0 z-10 w-36 bg-card px-3 py-2 text-left sm:w-56">
              <h2 className={cn("font-display text-sm font-semibold uppercase tracking-wider", labelColour)}>{label} · {team.roundsWon}</h2>
            </th>
            {COLUMNS.map((column) => <th key={column} scope="col" className="px-2 py-2 text-right font-normal">{column}</th>)}
          </tr>
        </thead>
        <tbody>
          {team.players.map((player) => {
            const tier = player.tierId ? proto.tiers.get(player.tierId) : undefined
            return (
              <tr key={player.puuid} data-tracked={player.isTracked}>
                <td className={cn("sticky left-0 z-10 border-t border-border px-3 py-1.5", player.isTracked ? TRACKED_BG : "bg-card")}>
                  <span className="flex items-center gap-1.5">
                    <PlayerName proto={proto} player={player} className="flex-1" />
                    {tier && <span className="max-sm:hidden"><RankEmblem iconUrl={tier.iconUrl} name={tier.name ?? "Rank"} size={22} /></span>}
                  </span>
                </td>
                {playerCells(player).map((cell, cellIndex) => (
                  <td key={COLUMNS[cellIndex]} className={cn("border-t border-border px-2 py-1.5 text-right font-mono", player.isTracked && TRACKED_BG, cellIndex === 0 && "font-semibold")}>{cell}</td>
                ))}
              </tr>
            )
          })}
        </tbody>
      </table>
    </section>
  )
}

export const ColumnGuide = () => <p className="text-xs text-muted-foreground">{COLUMN_GUIDE}</p>

/** One Tracked Player as a compact card. */
export function SquadCard({ proto, player, position, lobbySize, className }: { proto: MatchProto; player: MatchDetailPlayer; position: number; lobbySize: number; className?: string }) {
  const agent = player.agentId ? proto.agents.get(player.agentId) : undefined
  return (
    <li className={cn("relative overflow-hidden rounded-lg border border-border bg-card p-3", className)}>
      {agent?.portraitUrl && <img src={agent.portraitUrl} alt="" aria-hidden loading="lazy" className="pointer-events-none absolute -right-1 bottom-0 h-full max-w-[40%] object-contain object-bottom opacity-70" />}
      <div className="relative">
        <p className="flex items-center gap-1.5 font-display text-lg font-semibold">{shortName(player.riotId)}<MvpMarks player={player} /></p>
        <p className="text-xs text-muted-foreground">{agent?.name ?? "Unknown agent"} · <span className="text-primary">#{position} of {lobbySize}</span> {player.rrChange !== null && <RrChip rr={player.rrChange} className="ml-1 text-xs" />}</p>
        <dl className="mt-2 grid max-w-[15rem] grid-cols-3 gap-x-4 gap-y-1.5">
          {[["ACS", formatAcs(player.acs)], ["K/D/A", `${player.kills}/${player.deaths}/${player.assists}`], ["ADR", fmt(player.adr)], ["HS%", fmtPercent(player.hsPercent)], ["FB", player.firstBloods], ["Kill rnds", `${player.killRounds}/${proto.match.roundsPlayed}`]].map(([name, value]) => (
            <div key={name}><dt className="text-[10px] uppercase tracking-wider text-muted-foreground">{name}</dt><dd className="font-mono text-sm font-semibold">{value}</dd></div>
          ))}
        </dl>
      </div>
    </li>
  )
}

/** Auto-fit grid, so the cards always fill the row (audit 4). */
export function SquadCards({ proto }: { proto: MatchProto }) {
  const lobby = lobbyOf(proto)
  if (!proto.match.squad.length) return null
  return (
    <section aria-labelledby="squad-heading">
      <div className="mb-2 flex items-baseline justify-between gap-3">
        <h2 id="squad-heading" className="font-display text-lg font-semibold uppercase tracking-wider">Your squad</h2>
        <RrChip rr={squadRr(proto)} />
      </div>
      <ul className="grid gap-3 [grid-template-columns:repeat(auto-fit,minmax(min(100%,17rem),1fr))]">
        {proto.match.squad.map((player) => <SquadCard key={player.puuid} proto={proto} player={player} position={lobby.findIndex((lobbyPlayer) => lobbyPlayer.puuid === player.puuid) + 1} lobbySize={lobby.length} />)}
      </ul>
    </section>
  )
}

/* ---------- Rounds ---------- */

const END_ICON: Record<RoundEndType, { Icon: LucideIcon; label: string }> = {
  Elimination: { Icon: Skull, label: "Elimination" }, Defuse: { Icon: Scissors, label: "Spike defused" }, Detonate: { Icon: Bomb, label: "Spike detonated" },
  Timer: { Icon: Timer, label: "Time expired" }, Surrendered: { Icon: Flag, label: "Surrendered" }, Unknown: { Icon: HelpCircle, label: "Unknown" },
}
const formatClock = (timeMs: number) => `${Math.floor(timeMs / 60000)}:${String(Math.floor((timeMs % 60000) / 1000)).padStart(2, "0")}`
const money = (value: number) => Math.round(value).toLocaleString("en-US")
const wonClasses = (squadWon: boolean) => (squadWon ? "border-win/40 bg-win/10 text-win" : "border-loss/40 bg-loss/10 text-loss")

function BuyTile({ label, labelColour, buy }: { label: string; labelColour: string; buy: TeamBuy }) {
  return (
    <div className="rounded-md bg-muted/40 px-3 py-2">
      <p className={cn("text-xs font-medium uppercase tracking-wider", labelColour)}>{label}{buy.buyType && ` · ${buy.buyType === "Half" ? "Half buy" : buy.buyType}`}</p>
      {buy.loadout === null ? <p className="text-sm text-muted-foreground">No data</p> : (
        <dl className="mt-0.5 flex gap-4 text-sm">
          <div><dt className="text-[10px] uppercase tracking-wider text-muted-foreground">Avg loadout</dt><dd className="font-mono font-semibold">{money(buy.loadout)}</dd></div>
          {buy.bankAfter !== null && <div><dt className="text-[10px] uppercase tracking-wider text-muted-foreground">Avg credits left</dt><dd className="font-mono font-semibold">{money(buy.bankAfter)}</dd></div>}
        </dl>
      )}
    </div>
  )
}

/**
 * Round strip + selected Round. `stripMode="scroll"` keeps the strip on one swipeable line; "wrap" lets it wrap.
 * The kill feed is a 4-column grid whose name columns truncate, and agent icons hide below sm, so it never overflows 390 px (audit mobile 13).
 */
export function RoundsView({ proto, hrefFor, stripMode }: { proto: MatchProto; hrefFor: (roundNo: number) => string; stripMode: "wrap" | "scroll" }) {
  const { strip, selected } = proto.rounds
  if (!selected) return <p className="rounded-lg border border-border p-6 text-muted-foreground">No Round data for this Match.</p>
  const SelectedIcon = END_ICON[selected.endType].Icon
  const agentIcon = (agentId: string | null) => {
    const agent = agentId ? proto.agents.get(agentId) : undefined
    return <span className="max-sm:hidden"><AgentIcon iconUrl={agent?.iconUrl ?? null} name={agent?.name ?? "Unknown agent"} size="sm" /></span>
  }
  const selectedIndex = strip.findIndex((stripRound) => stripRound.roundNo === selected.roundNo)
  const previousRound = strip[selectedIndex - 1]
  const nextRound = strip[selectedIndex + 1]
  return (
    <div className="space-y-4">
      <section className="space-y-3 rounded-lg border border-border bg-card p-3 sm:p-4">
        <ol aria-label="Rounds" className={cn("flex items-start gap-x-1.5 gap-y-3", stripMode === "wrap" ? "flex-wrap" : "snap-x overflow-x-auto pb-2")}>
          {strip.map((stripRound) => {
            const { Icon, label } = END_ICON[stripRound.endType]
            const isSelected = stripRound.roundNo === selected.roundNo
            return (
              <li key={stripRound.roundNo} className="flex shrink-0 snap-center items-start gap-1.5">
                {stripRound.swapBefore && <span className="flex h-9 rotate-180 items-center border-r border-border pr-1.5 text-[10px] uppercase tracking-widest text-muted-foreground [writing-mode:vertical-rl]">Swap</span>}
                <Link href={hrefFor(stripRound.roundNo)} scroll={false} aria-current={isSelected ? "true" : undefined} aria-label={`Round ${stripRound.roundNo}: ${label}, ${stripRound.squadWon ? "won" : "lost"}`} title={`Round ${stripRound.roundNo}: ${label}`}
                  className={cn("flex w-9 flex-col items-center gap-1 rounded-md py-1 text-xs text-muted-foreground", isSelected && "bg-primary/10 ring-2 ring-primary")}>
                  <span className={cn("flex size-7 items-center justify-center rounded-md border", wonClasses(stripRound.squadWon))}><Icon aria-hidden className="size-4" /></span>
                  <span className="font-mono">{stripRound.roundNo}</span>
                </Link>
              </li>
            )
          })}
        </ol>
        <ul className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted-foreground">
          {Object.values(END_ICON).filter((endIcon) => endIcon.label !== "Unknown").map(({ Icon, label }) => <li key={label} className="inline-flex items-center gap-1.5"><Icon aria-hidden className="size-3.5" />{label}</li>)}
        </ul>
      </section>
      <section className="space-y-3 rounded-lg border border-border bg-card p-3 sm:p-4">
        <div className="flex items-center gap-3">
          <span className={cn("flex size-11 shrink-0 items-center justify-center rounded-md border", wonClasses(selected.squadWon))}><SelectedIcon aria-hidden className="size-5" /></span>
          <div className="min-w-0 flex-1">
            <h2 className="font-display text-lg font-semibold uppercase tracking-wider">Round {selected.roundNo} · <span className={selected.squadWon ? "text-win" : "text-loss"}>{selected.squadWon ? "Won" : "Lost"}</span></h2>
            <p className="text-sm text-muted-foreground">
              {selected.squadSide && `${selected.squadSide} · `}{END_ICON[selected.endType].label}
              {selected.plantSite && ` · planted ${selected.plantSite}${selected.plantMs !== null ? ` ${formatClock(selected.plantMs)}` : ""}`}
              {selected.defuseMs !== null && ` · defused ${formatClock(selected.defuseMs)}`}
            </p>
          </div>
          <p className="shrink-0 font-display text-2xl font-bold whitespace-nowrap" aria-label={`Score after Round ${selected.roundNo}: ${selected.scoreAfter[0]} to ${selected.scoreAfter[1]}`}>
            <span className="text-win">{selected.scoreAfter[0]}</span> : <span className="text-loss">{selected.scoreAfter[1]}</span>
          </p>
        </div>
        <div className="grid gap-2 sm:grid-cols-2">
          <BuyTile label="Your team" labelColour="text-win" buy={selected.squadBuy} />
          <BuyTile label="Enemy" labelColour="text-loss" buy={selected.enemyBuy} />
        </div>
        <div className="flex items-center justify-between gap-3">
          <h3 className="font-display text-sm font-semibold uppercase tracking-wider">Kill feed</h3>
          <div className="flex gap-2 text-xs">
            {previousRound && <Link scroll={false} href={hrefFor(previousRound.roundNo)} className="rounded border border-border px-2 py-1 hover:bg-muted">Prev round</Link>}
            {nextRound && <Link scroll={false} href={hrefFor(nextRound.roundNo)} className="rounded border border-border px-2 py-1 hover:bg-muted">Next round</Link>}
          </div>
        </div>
        {selected.kills.length === 0 ? <p className="text-sm text-muted-foreground">No kills recorded for this Round.</p> : (
          <ol className="space-y-1.5 text-sm">
            {selected.kills.map((kill, index) => (
              <li key={index} className={cn("grid grid-cols-[2.25rem_minmax(0,1fr)_3.5rem_minmax(0,1fr)] items-center gap-2 rounded-md border-l-2 bg-muted/40 px-2 py-1.5 sm:grid-cols-[3rem_minmax(0,1fr)_5rem_minmax(0,1fr)] sm:gap-3 sm:px-3", kill.killerIsSquadTeam ? "border-win" : "border-loss")}>
                <span className="font-mono text-xs text-muted-foreground">{formatClock(kill.timeMs)}</span>
                <span className="flex min-w-0 items-center justify-end gap-2"><span className={cn("truncate font-medium", kill.killerIsTracked && "text-primary")}>{kill.killer ?? "Unknown"}</span>{agentIcon(kill.killerAgentId)}</span>
                <span className="flex justify-center">
                  {kill.weaponImageUrl ? <img src={kill.weaponImageUrl} alt={kill.weaponName ?? "Weapon"} className="h-5 max-w-full object-contain" /> : <span className="truncate text-[10px] text-muted-foreground">{kill.weaponName ?? "?"}</span>}
                </span>
                <span className="flex min-w-0 items-center gap-2">{agentIcon(kill.victimAgentId)}<span className={cn("truncate font-medium", kill.victimIsTracked && "text-primary")}>{kill.victim ?? "Unknown"}</span></span>
                {kill.assistants.length > 0 && <span className="col-span-3 col-start-2 truncate text-xs text-muted-foreground">Assists: {kill.assistants.join(", ")}</span>}
              </li>
            ))}
          </ol>
        )}
      </section>
    </div>
  )
}

/* ---------- Economy ---------- */

const AXIS = 34, BAR = 9, GROUP = 26, CHART_H = 150, TOP = 8, GRID_LINES = 4

/** Real-pixel SVG (no scaling, so axis text is 10 px at every width; audit 10). Your team = brand teal, enemy = neutral slate (red means "loss" elsewhere; audit 9). No fading: the dot row shows who won each Round. */
function LoadoutChart({ proto }: { proto: MatchProto }) {
  const { rounds } = proto.economy
  const maxLoadout = Math.max(1, ...rounds.flatMap((round) => [round.squadLoadout ?? 0, round.enemyLoadout ?? 0]))
  const gridStep = Math.max(1000, Math.ceil(maxLoadout / GRID_LINES / 1000) * 1000)
  const scaleMax = gridStep * GRID_LINES
  const baseline = TOP + CHART_H
  const yOf = (loadout: number) => baseline - (loadout / scaleMax) * CHART_H
  const width = AXIS + rounds.length * GROUP
  const swapIndex = rounds.findIndex((round) => round.swapBefore)
  const halftime = swapIndex > 0 ? swapIndex : rounds.length > 12 ? 12 : -1
  const bar = (loadout: number | null, x: number, label: string, className: string) =>
    loadout === null
      ? <rect x={x} y={baseline - 6} width={BAR} height={6} fill="none" strokeDasharray="2 1" className="stroke-muted-foreground"><title>{`${label}: no data`}</title></rect>
      : <rect x={x} y={yOf(loadout)} width={BAR} height={baseline - yOf(loadout)} rx={1} className={className}><title>{`${label}: ${Math.round(loadout)}`}</title></rect>
  return (
    <div className="overflow-x-auto">
      <svg width={width} height={baseline + 34} role="img" aria-label="Bar chart of average loadout value per Round for your team and the enemy, with the Round winner marked under each Round number.">
        {Array.from({ length: GRID_LINES }, (_, index) => {
          const value = gridStep * (index + 1)
          return (
            <g key={value}>
              <line x1={AXIS} x2={width} y1={yOf(value)} y2={yOf(value)} strokeDasharray="2 3" strokeWidth={0.5} className="stroke-border" />
              <text x={AXIS - 6} y={yOf(value) + 3} textAnchor="end" fontSize={10} className="fill-muted-foreground">{`${value / 1000}k`}</text>
            </g>
          )
        })}
        {halftime > 0 && <line x1={AXIS + halftime * GROUP} x2={AXIS + halftime * GROUP} y1={0} y2={baseline + 28} strokeDasharray="2 2" className="stroke-muted-foreground" />}
        {rounds.map((round, index) => {
          const x = AXIS + index * GROUP + 3
          return (
            <g key={round.roundNo}>
              {bar(round.squadLoadout, x, `Round ${round.roundNo} your team`, "fill-primary")}
              {bar(round.enemyLoadout, x + BAR + 1, `Round ${round.roundNo} enemy`, "fill-muted-foreground")}
              <text x={x + BAR} y={baseline + 14} textAnchor="middle" fontSize={10} className="fill-muted-foreground">{round.roundNo}</text>
              <circle cx={x + BAR} cy={baseline + 26} r={3} className={round.squadWon ? "fill-win" : "fill-loss"}><title>{`Round ${round.roundNo} won by ${round.squadWon ? "your team" : "the enemy"}`}</title></circle>
            </g>
          )
        })}
      </svg>
    </div>
  )
}

export function EconomyView({ proto }: { proto: MatchProto }) {
  const { economy } = proto
  if (!economy.rounds.length) return <p className="rounded-lg border border-border p-6 text-muted-foreground">No economy data for this Match.</p>
  return (
    <div className="space-y-4">
      <ul className="grid grid-cols-2 gap-2 md:grid-cols-4">
        {BUY_TYPES.map((buyType) => {
          const { won, played } = economy.tiles[buyType]
          return (
            <li key={buyType} className="rounded-lg border border-border bg-card p-3">
              <p className="text-xs font-medium uppercase tracking-wider text-muted-foreground">{buyType} rounds won</p>
              <p className="font-mono text-2xl font-bold">{won}<span className="text-muted-foreground">/{played}</span></p>
              <p className="text-xs text-muted-foreground">{played ? `${Math.round((won / played) * 100)}% won` : "No Rounds"}</p>
            </li>
          )
        })}
      </ul>
      <section className="rounded-lg border border-border bg-card p-3 sm:p-4">
        <h2 className="font-display text-lg font-semibold uppercase tracking-wider">Loadout per Round</h2>
        <p className="mb-2 text-xs text-muted-foreground">Average loadout value per player. The tiles above count the Tracked Players&apos; own buys.</p>
        <LoadoutChart proto={proto} />
        <ul className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted-foreground">
          <li className="flex items-center gap-1.5"><span aria-hidden className="size-2 rounded-sm bg-primary" />Your team</li>
          <li className="flex items-center gap-1.5"><span aria-hidden className="size-2 rounded-sm bg-muted-foreground" />Enemy</li>
          <li className="flex items-center gap-1.5"><span aria-hidden className="size-2 rounded-full bg-win" />Round won</li>
          <li className="flex items-center gap-1.5"><span aria-hidden className="size-2 rounded-full bg-loss" />Round lost</li>
        </ul>
      </section>
    </div>
  )
}
