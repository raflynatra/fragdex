import { Crown } from "lucide-react"
import { EmptyBox } from "@/components/layout/state-box"
import { AWARD_ROWS } from "@/components/squad/award-rows"
import { cn } from "cn"
import type { AwardKey } from "@/db/awards"
import type { SquadPrototypeData } from "./data"
import { AwardName, PageHeading, PlayerLink, recordLine, recordsHeld, SECTION_TITLE, UnrankedNote } from "./parts"
import { PointsInfo } from "./points-info"

/** C: Trophy cabinet. One card per player showing everything they hold (Awards with values, Records with Match links); no section is a table. Only holders get a card. */
export function SquadC({ data }: { data: SquadPrototypeData }) {
  const valueOf = (awardKey: AwardKey) => {
    const award = data.awards.awards.find((candidate) => candidate.key === awardKey)!
    return award.value === null ? "—" : AWARD_ROWS[awardKey].format(award.value)
  }
  const holdersByPuuid = new Map<string, { player: { puuid: string; riotId: string; agentId: string | null }; points: number; awardKeys: AwardKey[] }>()
  for (const standing of data.standings) holdersByPuuid.set(standing.puuid, { player: standing, points: standing.points, awardKeys: standing.awardsHeld })
  const recordHolders = new Map<string, ReturnType<typeof recordsHeld>>()
  for (const held of recordsHeld(data)) recordHolders.set(held.record.puuid, [...(recordHolders.get(held.record.puuid) ?? []), held])
  for (const [puuid, held] of recordHolders) if (!holdersByPuuid.has(puuid)) holdersByPuuid.set(puuid, { player: held[0].record, points: 0, awardKeys: [] })
  const cabinet = [...holdersByPuuid.values()]
    .filter((holder) => holder.awardKeys.length > 0 || recordHolders.has(holder.player.puuid))
    .sort((first, second) => second.awardKeys.length + (recordHolders.get(second.player.puuid)?.length ?? 0) - first.awardKeys.length - (recordHolders.get(first.player.puuid)?.length ?? 0) || second.points - first.points)
  const leaderPoints = data.standings[0]?.points

  return (
    <main className="mx-auto w-full max-w-5xl flex-1 space-y-6 px-4 py-6 sm:px-6">
      <PageHeading data={data}>
        <span className="inline-flex items-center gap-1 text-sm text-muted-foreground">Points rule<PointsInfo /></span>
      </PageHeading>
      <h2 className={SECTION_TITLE}>Trophy cabinet</h2>
      {cabinet.length === 0 ? (
        <EmptyBox message="Nothing held yet" hint="Awards and Records appear once the squad has a Competitive Match." />
      ) : (
        <ul className="grid gap-4 md:grid-cols-2">
          {cabinet.map((holder) => {
            const records = recordHolders.get(holder.player.puuid) ?? []
            const isMvp = holder.points > 0 && holder.points === leaderPoints
            return (
              <li key={holder.player.puuid} className={cn("flex flex-col gap-3 rounded-lg border bg-card p-4", isMvp ? "border-amber-400/40 md:col-span-2" : "border-border")}>
                <div className="flex items-center gap-2">
                  <PlayerLink data={data} player={holder.player} className="font-display text-xl font-semibold" />
                  {isMvp && <span className="inline-flex items-center gap-1 text-sm font-semibold text-amber-400"><Crown aria-hidden className="size-4" />Squad MVP</span>}
                  <span className="ml-auto text-sm tabular-nums text-muted-foreground">{holder.points > 0 ? `${holder.points} pts` : "Records only"}</span>
                </div>
                {holder.awardKeys.length > 0 && (
                  <ul aria-label="Awards held" className={cn("grid gap-x-6 gap-y-1.5 text-sm", isMvp ? "sm:grid-cols-2 lg:grid-cols-3" : "sm:grid-cols-2 md:grid-cols-1 lg:grid-cols-2")}>
                    {holder.awardKeys.map((awardKey) => (
                      <li key={awardKey} className="flex items-center justify-between gap-2">
                        <AwardName awardKey={awardKey} className="min-w-0 text-primary" />
                        <span className="font-display font-semibold tabular-nums">{valueOf(awardKey)}</span>
                      </li>
                    ))}
                  </ul>
                )}
                {records.length > 0 && (
                  <ul aria-label="Records held" className="space-y-1.5 border-t border-border pt-3 text-sm">
                    {records.map(({ definition, record }) => {
                      const line = recordLine(data, record, definition.detail)
                      return (
                        <li key={definition.key}>
                          <a href={line.href} className="flex flex-wrap items-baseline justify-between gap-x-3 hover:underline">
                            <span><span className="font-display font-semibold">{definition.format(record.value)}</span> <span className="text-muted-foreground">{definition.title}</span></span>
                            <span className="text-xs text-muted-foreground">{line.context}</span>
                          </a>
                        </li>
                      )
                    })}
                  </ul>
                )}
              </li>
            )
          })}
        </ul>
      )}
      <UnrankedNote data={data} />
    </main>
  )
}
