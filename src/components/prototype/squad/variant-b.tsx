import { EmptyBox } from "@/components/layout/state-box"
import { AWARD_ROWS } from "@/components/squad/award-rows"
import { cn } from "cn"
import type { SquadPrototypeData } from "./data"
import { awardGap, PageHeading, PlayerLink, recordLine, recordsHeld, SECTION_TITLE, UnrankedNote } from "./parts"
import { PointsInfo } from "./points-info"

/** B: Awards ledger. Awards first, one row each with tie marker and the gap to the runner-up; Squad MVP is a slim podium strip; Records are five tiles in one card-coloured panel. */
export function SquadB({ data }: { data: SquadPrototypeData }) {
  const podium = data.standings.slice(0, 3)
  return (
    <main className="mx-auto w-full max-w-5xl flex-1 space-y-8 px-4 py-6 sm:px-6">
      <PageHeading data={data} />
      {podium.length > 0 && (
        <section aria-label="Squad MVP" className="flex flex-col gap-x-6 gap-y-2 rounded-lg border border-border bg-card px-4 py-3 sm:flex-row sm:items-center">
          <span className="flex items-center gap-1 text-sm font-semibold uppercase tracking-wider text-amber-400">Squad MVP<PointsInfo /></span>
          <ol className="flex min-w-0 flex-1 flex-col gap-x-5 gap-y-1.5 sm:flex-row sm:flex-wrap">
            {podium.map((standing, index) => (
              <li key={standing.puuid} className={cn("flex min-w-0 items-center gap-2", index === 0 ? "text-base font-semibold" : "text-sm text-muted-foreground")}>
                <span className="font-display">#{index + 1}</span>
                <PlayerLink data={data} player={standing} />
                <span className={cn("whitespace-nowrap tabular-nums", index === 0 && "text-amber-400")}>{standing.points} pts</span>
              </li>
            ))}
          </ol>
        </section>
      )}
      <section aria-labelledby="awards-heading" className="space-y-3">
        <h2 id="awards-heading" className={SECTION_TITLE}>Awards</h2>
        {data.awards.awards.length === 0 ? (
          <EmptyBox message="Not enough ranked players for Awards" hint="Awards need at least 3 players with 10 Matches in this Mode and Act. Switch Act to All-time." />
        ) : (
          <ul className="divide-y divide-border overflow-hidden rounded-lg border border-border bg-card">
            {data.awards.awards.map((award) => {
              const row = AWARD_ROWS[award.key]
              const gap = awardGap(award)
              return (
                <li key={award.key} className="grid grid-cols-[1fr_auto] items-center gap-x-4 gap-y-1 px-4 py-3 md:grid-cols-[13rem_1fr_6rem_1fr]">
                  <div className="min-w-0">
                    <p className="flex items-center gap-1.5 font-semibold"><row.icon aria-hidden className="size-4 shrink-0 text-primary" />{row.name}</p>
                    <p className="text-xs text-muted-foreground">{row.stat}</p>
                  </div>
                  <p className="text-right font-display text-xl font-bold tabular-nums md:order-3 md:text-left">{award.value === null ? "—" : row.format(award.value)}</p>
                  <div className="col-span-2 flex min-w-0 flex-wrap items-center gap-x-4 gap-y-1 md:order-2 md:col-span-1">
                    {award.holders.map((player) => <PlayerLink key={player.puuid} data={data} player={player} className="font-medium" />)}
                    {gap.isTied && <span className="rounded-full border border-border px-2 text-xs text-muted-foreground">Tied</span>}
                  </div>
                  <p className="col-span-2 text-xs text-muted-foreground md:order-4 md:col-span-1">{gap.text ?? (gap.isTied ? "Shared first place" : "No runner-up")}</p>
                </li>
              )
            })}
          </ul>
        )}
        <UnrankedNote data={data} />
      </section>
      <section aria-labelledby="records-heading" className="space-y-3">
        <h2 id="records-heading" className={SECTION_TITLE}>Records</h2>
        <ul className="grid grid-cols-2 gap-px overflow-hidden rounded-lg border border-border bg-border lg:grid-cols-5">
          {recordsHeld(data).map(({ definition, record }, index) => {
            const line = recordLine(data, record, definition.detail)
            return (
              <li key={definition.key} className={cn("bg-card", index === 0 && "col-span-2 lg:col-span-1")}>
                <a href={line.href} className="flex h-full flex-col gap-0.5 p-4 hover:bg-muted/50">
                  <span className="text-xs text-muted-foreground">{definition.title}</span>
                  <span className="font-display text-2xl font-bold">{definition.format(record.value)}</span>
                  <span className="truncate text-sm">{record.riotId}</span>
                  <span className="text-xs text-muted-foreground">{line.context}</span>
                </a>
              </li>
            )
          })}
        </ul>
      </section>
    </main>
  )
}
