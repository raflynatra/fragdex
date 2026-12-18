import { ChevronDown } from "lucide-react"
import { cn } from "cn"
import { AgentIcon } from "@/components/atoms/agent-icon"
import { RankEmblem } from "@/components/atoms/rank-emblem"
import { ResultPips } from "@/components/atoms/result-pips"
import { RrProgress } from "@/components/atoms/rr-progress"
import { isUnderRankThreshold, RANK_PLACEMENT_MATCHES } from "@/lib/directory"
import { formatPercent } from "@/lib/format-stat"
import { ActProgressChart } from "@/app/s/[squadSlug]/p/[riotId]/act-progress-chart"
import { LatestMatches } from "@/app/s/[squadSlug]/p/[riotId]/matches-list"
import { PlaysWith } from "@/app/s/[squadSlug]/p/[riotId]/teammates-table"
import { Sparkline } from "@/app/s/[squadSlug]/p/[riotId]/sparkline"
import { TopMaps } from "@/app/s/[squadSlug]/p/[riotId]/top-maps"
import { AgentRows, CompareButton, lastTenRecord, ProtoTabs, RoundImpactRates, STAT_DEFS, standingOf, subline } from "./parts"
import type { ProfileProto } from "./profile-data"

/** A closed-by-default section: the summary carries a one-line teaser so the content stays discoverable without the scroll. */
function Fold({ title, teaser, children, className }: { title: string; teaser: string; children: React.ReactNode; className?: string }) {
  return (
    <details className={cn("group rounded-lg border border-border bg-muted/30", className)}>
      <summary className="flex min-h-11 cursor-pointer list-none items-center gap-3 px-4 py-2 outline-none focus-visible:ring-2 focus-visible:ring-ring [&::-webkit-details-marker]:hidden">
        <span className="text-sm font-semibold">{title}</span>
        <span className="min-w-0 flex-1 truncate text-right text-xs text-muted-foreground">{teaser}</span>
        <ChevronDown className="size-4 shrink-0 text-muted-foreground transition-transform group-open:rotate-180" aria-hidden />
      </summary>
      <div className="px-2 pb-2 [&>section]:border-0 [&>section]:bg-transparent [&>section]:p-2">{children}</div>
    </details>
  )
}

/**
 * C "Summary first": the hero is a flat card (no splash, portrait only from md up) whose three tiles are the numbers people look for (Rank, Performance Score + standing, Last 10).
 * The Overview shows the stats as a swipe row on mobile (a grid from lg) and folds Act progress, agents, maps and teammates into one-line teasers.
 */
export function ProfileC({ proto }: { proto: ProfileProto }) {
  const rank = proto.rank
  const performance = STAT_DEFS[0]
  const performanceStanding = standingOf(proto, "performanceScore")
  const bestAgent = proto.agents[0]
  const bestMap = [...proto.maps].sort((first, second) => second.matches - first.matches)[0]
  return (
    <>
      <header className="relative overflow-hidden border-b border-border bg-card">
        {proto.agent?.portraitUrl && (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={proto.agent.portraitUrl} alt="" className="pointer-events-none absolute inset-y-0 right-0 hidden h-full w-1/4 object-contain object-right opacity-60 md:block" />
        )}
        <div className="relative mx-auto max-w-7xl px-4 pt-4 sm:px-6 sm:pt-5">
          <div className="flex items-center gap-3">
            {proto.agent && <AgentIcon iconUrl={proto.agent.iconUrl} name={proto.agent.name} className="size-10 sm:size-14" />}
            <div className="min-w-0 flex-1">
              <h1 className="truncate font-display text-2xl font-bold sm:text-3xl">{proto.riotId}</h1>
              <p className="text-xs text-muted-foreground sm:text-sm">{subline(proto)}</p>
            </div>
            <CompareButton />
          </div>
          <div className="mt-3 grid grid-cols-[7fr_5fr_5fr] gap-2 pb-4 sm:max-w-2xl sm:gap-3">
            <div className="min-w-0 rounded-lg bg-muted/50 p-2.5 sm:p-3">
              <p className="text-xs text-muted-foreground">{rank?.isPeak ? "Peak rank" : "Rank"}</p>
              {rank ? (
                <>
                  <div className="mt-1 flex items-center gap-1.5"><RankEmblem iconUrl={rank.iconUrl} name={rank.name} size={28} /><p className="text-sm font-semibold leading-tight sm:text-base">{rank.name}</p></div>
                  {rank.rr !== null && <div className="mt-1"><RrProgress rr={rank.rr} tierColour={rank.colour} /></div>}
                </>
              ) : <p className="mt-1 text-sm text-muted-foreground">Unranked</p>}
            </div>
            <div className="min-w-0 rounded-lg bg-muted/50 p-2.5 sm:p-3">
              <p className="truncate text-xs text-muted-foreground">Performance</p>
              <p className="font-display text-xl font-semibold tabular-nums sm:text-2xl">{proto.overviewStats ? performance.format(proto.overviewStats.performanceScore.value) : "—"}</p>
              <p className={cn("truncate text-xs", performanceStanding.isBest ? "text-primary" : "text-muted-foreground")}>{performanceStanding.text}</p>
            </div>
            <div className="min-w-0 rounded-lg bg-muted/50 p-2.5 sm:p-3">
              <p className="truncate text-xs text-muted-foreground">Last 10</p>
              {isUnderRankThreshold(proto.matchCount)
                ? <p className="font-mono text-xs text-muted-foreground">{proto.matchCount}/{RANK_PLACEMENT_MATCHES} to rank</p>
                : <><p className="font-display text-xl font-semibold sm:text-2xl">{lastTenRecord(proto.lastTen)}</p><div className="mt-0.5"><ResultPips results={proto.lastTen} /></div></>}
            </div>
          </div>
          <ProtoTabs proto={proto} />
        </div>
      </header>
      <main className="mx-auto w-full max-w-7xl space-y-4 px-4 py-4 sm:px-6 sm:py-6">
        {proto.overviewStats && (
          <div className="-mx-4 flex snap-x snap-mandatory gap-2 overflow-x-auto px-4 pb-1 sm:-mx-6 sm:px-6 lg:mx-0 lg:grid lg:grid-cols-6 lg:gap-3 lg:overflow-visible lg:px-0">
            {STAT_DEFS.map(({ key, label, format }) => {
              const standing = standingOf(proto, key)
              return (
                <div key={key} className="w-36 shrink-0 snap-start rounded-lg border border-border bg-muted/30 p-3 lg:w-auto">
                  <p className="truncate text-xs text-muted-foreground">{label}</p>
                  <p className="font-display text-2xl font-semibold tabular-nums">{format(proto.overviewStats![key].value)}</p>
                  <p className={cn("truncate text-xs", standing.isBest ? "text-primary" : "text-muted-foreground")}>{standing.text}</p>
                  <div className="mt-1"><Sparkline points={proto.overviewStats![key].series} label={`${label} per Match`} /></div>
                </div>
              )
            })}
          </div>
        )}
        <RoundImpactRates proto={proto} />
        <LatestMatches squadSlug={proto.squadSlug} matches={proto.matchRows} query="" matchesHref="#" />
        <div className="grid items-start gap-3 lg:grid-cols-2">
          {proto.actProgress.length > 1 && (
            <Fold title="Act progress" teaser={`${proto.actProgress.length} Matches · now ${proto.rank?.name ?? "unranked"}`} className="lg:col-span-2">
              <ActProgressChart points={proto.actProgress} tierNames={proto.tierNames} />
            </Fold>
          )}
          {bestAgent && <Fold title="Top agents" teaser={`${bestAgent.name} · ${bestAgent.matches} Matches · ${formatPercent(bestAgent.winPercent)}`}><AgentRows agents={proto.agents} /></Fold>}
          {bestMap && <Fold title="Top maps" teaser={`${bestMap.name} · ${bestMap.matches} Matches · ${formatPercent(bestMap.winPercent)}`}><TopMaps maps={proto.maps} /></Fold>}
          {proto.teammates.some((row) => row.matchesTogether > 0) && <Fold title="Plays with" teaser={`${proto.teammates.filter((row) => row.matchesTogether > 0).length} Tracked Players`}><PlaysWith teammates={proto.teammates} iconUrls={proto.teammateIconUrls} /></Fold>}
        </div>
      </main>
    </>
  )
}
