import { cn } from "cn"
import { AgentIcon } from "@/components/atoms/agent-icon"
import { RankEmblem } from "@/components/atoms/rank-emblem"
import { ResultPips } from "@/components/atoms/result-pips"
import { RrProgress } from "@/components/atoms/rr-progress"
import { isUnderRankThreshold, RANK_PLACEMENT_MATCHES } from "@/lib/directory"
import { ActProgressChart } from "@/app/s/[squadSlug]/p/[riotId]/act-progress-chart"
import { LatestMatches } from "@/app/s/[squadSlug]/p/[riotId]/matches-list"
import { PlaysWith } from "@/app/s/[squadSlug]/p/[riotId]/teammates-table"
import { Sparkline } from "@/app/s/[squadSlug]/p/[riotId]/sparkline"
import { TopMaps } from "@/app/s/[squadSlug]/p/[riotId]/top-maps"
import { AgentRows, CompareButton, HeroBand, ProtoTabs, RoundImpactRates, STAT_DEFS, standingOf, subline } from "./parts"
import type { ProfileProto } from "./profile-data"

/**
 * A "Compact band": the hero is two short rows (identity, then rank + RR + Last 10) and the Act progress chart leaves it for the Overview body.
 * Overview leads with six stat cards whose headline is the Squad Standing ("#3 of 8"), the value second.
 */
export function ProfileA({ proto }: { proto: ProfileProto }) {
  const rank = proto.rank
  return (
    <>
      <HeroBand proto={proto}>
        {proto.agent?.portraitUrl && (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={proto.agent.portraitUrl} alt="" className="pointer-events-none absolute inset-y-0 right-0 hidden h-full w-1/3 object-contain object-right opacity-50 [mask-image:linear-gradient(to_right,transparent,black_50%)] md:block" />
        )}
        <div className="relative mx-auto max-w-7xl px-4 pt-4 sm:px-6 sm:pt-5">
          <div className="flex items-center gap-3">
            {proto.agent && <AgentIcon iconUrl={proto.agent.iconUrl} name={proto.agent.name} className="size-12 ring-2 ring-primary ring-offset-2 ring-offset-card sm:size-16" />}
            <div className="min-w-0 flex-1">
              <h1 className="truncate font-display text-2xl font-bold sm:text-4xl">{proto.riotId}</h1>
              <p className="text-xs text-muted-foreground sm:text-sm">{subline(proto)}</p>
            </div>
            <CompareButton />
          </div>
          <div className="mt-3 grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-3 pb-3 md:max-w-3xl sm:mt-4 sm:gap-4">
            {rank ? (
              <>
                <RankEmblem iconUrl={rank.iconUrl} name={rank.name} size={44} />
                <div className="min-w-0">
                  <p className="truncate font-display text-base font-semibold sm:text-xl">{rank.isPeak ? `Peak · ${rank.name}` : rank.name}{!rank.isPeak && proto.peakRankName && <span className="ml-2 text-xs font-normal text-muted-foreground">Peak {proto.peakRankName}</span>}</p>
                  {rank.rr !== null && <RrProgress rr={rank.rr} tierColour={rank.colour} />}
                </div>
              </>
            ) : <p className="col-span-2 text-sm text-muted-foreground">not ranked yet</p>}
            {isUnderRankThreshold(proto.matchCount)
              ? <span className="font-mono text-xs text-muted-foreground">{proto.matchCount}/{RANK_PLACEMENT_MATCHES} to rank</span>
              : <div><p className="mb-0.5 text-xs text-muted-foreground">Last 10</p><ResultPips results={proto.lastTen} /></div>}
          </div>
          <div className="relative"><ProtoTabs proto={proto} /></div>
        </div>
      </HeroBand>
      <main className="mx-auto w-full max-w-7xl space-y-4 px-4 py-4 sm:px-6 sm:py-6">
        {proto.overviewStats && (
          <div className="grid grid-cols-2 gap-2 sm:gap-3 md:grid-cols-3 xl:grid-cols-6">
            {STAT_DEFS.map(({ key, label, format }) => {
              const standing = standingOf(proto, key)
              return (
                <div key={key} className={cn("min-w-0 rounded-lg border border-border bg-muted/30 p-3 sm:p-4", !proto.standings && "opacity-70")}>
                  <p className="truncate text-xs text-muted-foreground">{label}</p>
                  <p className={cn("font-display text-xl font-semibold leading-tight sm:text-2xl", standing.isBest ? "text-primary" : "")}>{standing.text}</p>
                  <p className="text-sm tabular-nums text-muted-foreground">{format(proto.overviewStats![key].value)}</p>
                  <div className="mt-1"><Sparkline points={proto.overviewStats![key].series} label={`${label} per Match`} /></div>
                </div>
              )
            })}
          </div>
        )}
        <RoundImpactRates proto={proto} />
        <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_20rem] lg:gap-6">
          <div className="min-w-0 space-y-4 lg:space-y-6">
            {proto.actProgress.length > 1 && <ActProgressChart points={proto.actProgress} tierNames={proto.tierNames} />}
            <LatestMatches squadSlug={proto.squadSlug} matches={proto.matchRows} query="" matchesHref="#" />
          </div>
          <aside className="grid min-w-0 content-start gap-4 sm:grid-cols-2 lg:grid-cols-1">
            <AgentRows agents={proto.agents} />
            {proto.maps.length > 0 && <TopMaps maps={proto.maps} />}
            <PlaysWith teammates={proto.teammates} iconUrls={proto.teammateIconUrls} />
          </aside>
        </div>
      </main>
    </>
  )
}
