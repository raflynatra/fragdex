import { Crown } from "lucide-react"
import { EmptyBox } from "@/components/layout/state-box"
import { AWARD_ROWS } from "@/components/squad/award-rows"
import type { SquadPrototypeData } from "./data"
import { PageHeading, PlayerLink, recordLine, recordsHeld, SECTION_TITLE, UnrankedNote } from "./parts"
import { PointsInfo } from "./points-info"

const medalKinds = [
  { key: "gold", place: "1st", dot: "bg-amber-400" },
  { key: "silver", place: "2nd", dot: "bg-slate-300" },
  { key: "bronze", place: "3rd", dot: "bg-orange-600" },
] as const

/** A: Medal table. The Squad MVP race as one ranked list: points, then every Award placement that earned them. Records are one divided list below. */
export function SquadA({ data }: { data: SquadPrototypeData }) {
  const leaderPoints = data.standings[0]?.points
  return (
    <main className="mx-auto w-full max-w-5xl flex-1 space-y-8 px-4 py-6 sm:px-6">
      <PageHeading data={data} />
      <section aria-labelledby="mvp-heading" className="space-y-3">
        <div className="flex items-center gap-1">
          <h2 id="mvp-heading" className={SECTION_TITLE}>Squad MVP race</h2>
          <PointsInfo />
        </div>
        {data.standings.length === 0 ? (
          <EmptyBox message="No Squad MVP yet" hint="It appears once 3 players have 10 Matches in this Mode and Act." />
        ) : (
          <ol className="divide-y divide-border overflow-hidden rounded-lg border border-border bg-card">
            {data.standings.map((standing, index) => {
              const isLeader = standing.points === leaderPoints
              const medals = data.medalsByPuuid[standing.puuid]
              return (
                <li key={standing.puuid} className="grid grid-cols-[2rem_1fr_auto] items-start gap-x-3 gap-y-2 px-4 py-3 md:grid-cols-[2rem_15rem_1fr_auto]">
                  <span className="pt-0.5 font-display text-lg font-semibold text-muted-foreground">{index + 1}</span>
                  <div className="flex min-w-0 items-center gap-2 pt-0.5 font-medium">
                    {isLeader && <Crown aria-label="Squad MVP" className="size-4 shrink-0 text-amber-400" />}
                    <PlayerLink data={data} player={standing} />
                  </div>
                  <p className="text-right font-display text-xl font-bold tabular-nums md:order-last">{standing.points}<span className="ml-1 text-xs font-normal text-muted-foreground">pts</span></p>
                  <ul className="col-span-3 space-y-1 text-sm md:col-span-1 md:col-start-3">
                    {medalKinds.map((kind) => medals?.[kind.key].length ? (
                      <li key={kind.key} className="flex gap-2">
                        <span className="flex w-10 shrink-0 items-center gap-1.5 text-muted-foreground"><span aria-hidden className={`size-2 rounded-full ${kind.dot}`} />{kind.place}</span>
                        <span>{medals[kind.key].map((awardKey) => AWARD_ROWS[awardKey].name).join(", ")}</span>
                      </li>
                    ) : null)}
                  </ul>
                </li>
              )
            })}
          </ol>
        )}
        <UnrankedNote data={data} />
      </section>
      <section aria-labelledby="records-heading" className="space-y-3">
        <h2 id="records-heading" className={SECTION_TITLE}>Records</h2>
        <ul className="divide-y divide-border overflow-hidden rounded-lg border border-border bg-card">
          {recordsHeld(data).map(({ definition, record }) => {
            const line = recordLine(data, record, definition.detail)
            return (
              <li key={definition.key}>
                <a href={line.href} className="grid grid-cols-[1fr_auto] items-center gap-x-4 gap-y-0.5 px-4 py-3 hover:bg-muted/50 sm:grid-cols-[14rem_9rem_1fr]">
                  <span className="col-span-2 text-sm text-muted-foreground sm:col-span-1">{definition.title}</span>
                  <span className="font-display text-xl font-bold sm:order-none">{definition.format(record.value)}</span>
                  <span className="min-w-0 text-right text-sm sm:text-left"><span className="block truncate">{record.riotId}</span><span className="block truncate text-xs text-muted-foreground">{line.context}</span></span>
                </a>
              </li>
            )
          })}
        </ul>
      </section>
    </main>
  )
}
