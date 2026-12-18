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
import { AgentRows, CompareButton, HeroBand, lastTenRecord, ProtoTabs, RoundImpactRates, STAT_DEFS, standingOf, subline } from "./parts"
import type { ProfileProto } from "./profile-data"

/**
 * B "Standing board": the hero keeps the agent art, but on its own (right half, never behind a chart) with a rank card beside the name.
 * The Overview opens with one ranked list instead of six cards: stat, value, a bar showing where the player sits in the Squad, and the sparkline from sm up.
 */
export function ProfileB({ proto }: { proto: ProfileProto }) {
  const rank = proto.rank
  return (
    <>
      <HeroBand proto={proto}>
        {proto.agent?.portraitUrl && (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={proto.agent.portraitUrl} alt="" className="pointer-events-none absolute inset-y-0 right-0 h-full w-3/5 object-contain object-right-top opacity-40 [mask-image:linear-gradient(to_right,transparent,black_45%)] sm:w-1/2 sm:opacity-70" />
        )}
        <div className="relative mx-auto max-w-7xl px-4 pt-4 sm:px-6 sm:pt-6">
          <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
            <div className="min-w-0">
              <p className="text-xs text-muted-foreground sm:text-sm">{subline(proto)}</p>
              <div className="mt-1 flex items-center gap-3">
                {proto.agent && <AgentIcon iconUrl={proto.agent.iconUrl} name={proto.agent.name} className="size-10 sm:hidden" />}
                <h1 className="min-w-0 truncate font-display text-3xl font-bold sm:text-5xl">{proto.riotId}</h1>
              </div>
              <CompareButton className="mt-3" />
            </div>
            <div className="flex w-full items-center gap-3 rounded-lg border border-border bg-background/70 p-3 backdrop-blur-sm sm:w-96">
              {rank ? (
                <>
                  <RankEmblem iconUrl={rank.iconUrl} name={rank.name} size={56} />
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-display text-xl font-semibold">{rank.isPeak ? `Peak · ${rank.name}` : rank.name}</p>
                    {rank.rr !== null && <RrProgress rr={rank.rr} tierColour={rank.colour} />}
                    {!rank.isPeak && proto.peakRankName && <p className="text-xs text-muted-foreground">Peak {proto.peakRankName}</p>}
                  </div>
                </>
              ) : <p className="text-sm text-muted-foreground">not ranked yet</p>}
              {isUnderRankThreshold(proto.matchCount)
                ? <span className="font-mono text-xs text-muted-foreground">{proto.matchCount}/{RANK_PLACEMENT_MATCHES} to rank</span>
                : <div className="shrink-0 text-right"><p className="text-xs text-muted-foreground">Last 10 · {lastTenRecord(proto.lastTen)}</p><div className="mt-1 flex justify-end"><ResultPips results={proto.lastTen} /></div></div>}
            </div>
          </div>
          <div className="relative mt-4"><ProtoTabs proto={proto} /></div>
        </div>
      </HeroBand>
      <main className="mx-auto w-full max-w-7xl space-y-4 px-4 py-4 sm:px-6 sm:py-6">
        {proto.overviewStats && (
          <section aria-label="Squad standing" className="rounded-lg border border-border bg-muted/30">
            <h2 className="px-4 pt-3 text-sm font-semibold text-muted-foreground">Squad standing <span className="font-normal">· higher is better, bar = place among ranked players</span></h2>
            <ul className="divide-y divide-border">
              {STAT_DEFS.map(({ key, label, format }) => {
                const standing = standingOf(proto, key)
                return (
                  <li key={key} className="grid grid-cols-[minmax(0,1fr)_auto_auto] items-center gap-x-3 gap-y-1.5 px-4 py-2.5 sm:gap-x-4 sm:grid-cols-[9rem_5rem_minmax(0,1fr)_7rem_7.5rem]">
                    <span className="order-1 truncate text-sm sm:order-none">{label}</span>
                    <span className="order-3 w-16 text-right font-display text-lg font-semibold tabular-nums sm:order-none sm:w-auto sm:text-left sm:text-2xl">{format(proto.overviewStats![key].value)}</span>
                    <div className="order-4 col-span-3 h-1.5 overflow-hidden rounded-full bg-muted sm:order-none sm:col-span-1" role="meter" aria-label={`${label} standing`} aria-valuenow={Math.round(standing.fill * 100)} aria-valuemin={0} aria-valuemax={100}>
                      <div className={cn("h-full rounded-full", standing.isBest ? "bg-primary" : "bg-foreground/40")} style={{ width: `${Math.max(standing.fill * 100, 4)}%` }} />
                    </div>
                    <span className={cn("hidden text-sm tabular-nums sm:block", standing.isBest ? "font-semibold text-primary" : "text-muted-foreground")}>{standing.text}</span>
                    <div className="hidden sm:block"><Sparkline points={proto.overviewStats![key].series} label={`${label} per Match`} /></div>
                    <span className={cn("order-2 text-xs sm:order-none tabular-nums sm:hidden", standing.isBest ? "font-semibold text-primary" : "text-muted-foreground")}>{standing.text}</span>
                  </li>
                )
              })}
            </ul>
          </section>
        )}
        <RoundImpactRates proto={proto} />
        <div className="grid gap-4 lg:grid-cols-3 lg:gap-6">
          <div className="min-w-0 lg:col-span-2"><LatestMatches squadSlug={proto.squadSlug} matches={proto.matchRows} query="" matchesHref="#" /></div>
          <div className="min-w-0"><AgentRows agents={proto.agents} /></div>
          {proto.actProgress.length > 1 && <div className="min-w-0 lg:col-span-2"><ActProgressChart points={proto.actProgress} tierNames={proto.tierNames} /></div>}
          <div className="grid min-w-0 content-start gap-4">
            {proto.maps.length > 0 && <TopMaps maps={proto.maps} />}
            <PlaysWith teammates={proto.teammates} iconUrls={proto.teammateIconUrls} />
          </div>
        </div>
      </main>
    </>
  )
}
