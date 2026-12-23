import type { ReactNode } from "react"
import Link from "next/link"
import { AgentIcon } from "@/components/atoms/agent-icon"
import { RankEmblem } from "@/components/atoms/rank-emblem"
import { ResultPips } from "@/components/atoms/result-pips"
import { RrProgress } from "@/components/atoms/rr-progress"
import { buttonVariants } from "@/components/ui/button"
import type { MatchResult } from "@/lib/directory"
import { isUnderRankThreshold, RANK_PLACEMENT_MATCHES } from "@/lib/directory"
import { rankColour } from "@/lib/rank-colour"

export interface ProfileHeroProps {
  riotId: string
  isLinkedPlayer: boolean
  matchCount: number
  isAllTime: boolean
  mapSplashUrl: string | null
  agent: { name: string; iconUrl: string | null; portraitUrl: string | null } | null
  /** The player card, shown instead of the main agent's icon when there is one. */
  cardUrl: string | null
  /** Current rank, or the Act's peak for a past Act (`isPeak`). Null: not ranked yet. */
  rank: { name: string; iconUrl: string | null; colour: string | null; rr: number | null; isPeak: boolean } | null
  /** "Peak · V26 · ACT VI" for a past Act, else null. */
  rankLabelPrefix: string | null
  /** Highest rank in the filter, shown next to the current rank. */
  peakRankName: string | null
  lastTen: MatchResult[]
  compareHref: string
  /** Tab row, rendered inside the band so the splash and portrait extend behind it. */
  tabs?: ReactNode
}

const pictureClassName = "size-12 ring-2 ring-primary ring-offset-2 ring-offset-card sm:size-16"

/** Winner A, compact band (48 px taller from xl, where the agent art shows): full-width, no radius, two short rows (identity, then rank + RR + Last 10) and the tab row. */
export function ProfileHero({ riotId, isLinkedPlayer, matchCount, isAllTime, mapSplashUrl, agent, cardUrl, rank, rankLabelPrefix, peakRankName, lastTen, compareHref, tabs }: ProfileHeroProps) {
  const isUnderThreshold = isUnderRankThreshold(matchCount)
  return (
    <header
      className="relative left-1/2 -mt-6 w-screen -translate-x-1/2 overflow-hidden border-y border-border bg-card bg-cover bg-center"
      style={mapSplashUrl ? { backgroundImage: `linear-gradient(rgb(0 0 0 / 0.7), rgb(0 0 0 / 0.7)), url(${mapSplashUrl})` } : undefined}
    >
      {agent?.portraitUrl && (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={agent.portraitUrl}
          alt=""
          className="pointer-events-none absolute inset-y-0 right-0 hidden h-full w-1/3 max-w-lg object-cover object-[50%_12%] opacity-50 [mask-image:linear-gradient(to_right,transparent,black_50%)] xl:block"
        />
      )}
      <div className="relative mx-auto max-w-7xl px-4 pt-4 sm:px-6 sm:pt-5 xl:pt-9">
        <div className="flex items-center gap-3">
          {cardUrl
            ? <span aria-hidden className="inline-flex shrink-0"><AgentIcon iconUrl={cardUrl} name={riotId} className={pictureClassName} showTitle={false} /></span> // decorative: the Riot ID is beside it
            : agent && <AgentIcon iconUrl={agent.iconUrl} name={agent.name} className={pictureClassName} />}
          <div className="min-w-0 flex-1">
            <h1 className="truncate font-display text-2xl font-bold sm:text-4xl">{riotId}</h1>
            <p className="text-[11px] uppercase tracking-wider text-muted-foreground">
              {isLinkedPlayer ? "Your profile" : "Tracked Player"} · {matchCount} Matches {isAllTime ? "all-time" : "this Act"}
            </p>
          </div>
          <Link href={compareHref} className={buttonVariants({ variant: "outline", className: "bg-background/80 max-md:h-11 max-md:px-4 dark:bg-background/80" })}>Compare</Link>
        </div>
        <div className="mt-3 flex flex-wrap items-center gap-x-6 gap-y-3 pb-3 sm:mt-4 xl:mt-8 xl:pb-7">
          {rank ? (
            <div className="flex min-w-64 flex-1 items-center gap-3 md:max-w-xl">
              <RankEmblem iconUrl={rank.iconUrl} name={rank.name} size={44} />
              <div className="min-w-0 flex-1">
                <p className="font-display text-lg font-semibold sm:text-xl" style={{ color: rankColour(rank.colour) }}>
                  {rankLabelPrefix ? `${rankLabelPrefix} · ${rank.name}` : rank.name}
                  {!rank.isPeak && peakRankName && <span className="ml-2 text-xs font-normal text-muted-foreground">Peak · {peakRankName}</span>}
                </p>
                {rank.rr !== null && <RrProgress rr={rank.rr} tierColour={rank.colour} />}
              </div>
            </div>
          ) : (
            <p className="text-sm text-muted-foreground">not ranked yet</p>
          )}
          {isUnderThreshold ? (
            <span className="font-mono text-xs text-muted-foreground">{matchCount}/{RANK_PLACEMENT_MATCHES} to rank</span>
          ) : (
            <div>
              <p className="mb-1 text-[11px] uppercase tracking-wider text-muted-foreground">Last 10</p>
              <ResultPips results={lastTen} />
            </div>
          )}
        </div>
        {tabs}
      </div>
    </header>
  )
}
