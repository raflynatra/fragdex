import type { ReactNode } from "react"
import Link from "next/link"
import { AgentIcon } from "@/components/atoms/agent-icon"
import { RankEmblem } from "@/components/atoms/rank-emblem"
import { ResultPips } from "@/components/atoms/result-pips"
import { RrProgress } from "@/components/atoms/rr-progress"
import { buttonVariants } from "@/components/ui/button"
import type { MatchResult } from "@/lib/directory"
import { isUnderRankThreshold, RANK_PLACEMENT_MATCHES } from "@/lib/directory"

export interface ProfileHeroProps {
  riotId: string
  isLinkedPlayer: boolean
  matchCount: number
  isAllTime: boolean
  mapSplashUrl: string | null
  agent: { name: string; iconUrl: string | null; portraitUrl: string | null } | null
  /** Current rank, or the Act's peak for a past Act (`isPeak`). Null: not ranked yet. */
  rank: { name: string; iconUrl: string | null; colour: string | null; rr: number | null; isPeak: boolean } | null
  /** "Peak · V26 · ACT VI" for a past Act, else null. */
  rankLabelPrefix: string | null
  /** Highest rank in the filter, shown next to the current rank. */
  peakRankName: string | null
  lastTen: MatchResult[]
  compareHref: string
  /** Act progress card, shown on the right (stacks below on narrow screens). */
  progressChart?: ReactNode
  /** Tab row, rendered inside the band so the splash and portrait extend behind it. */
  tabs?: ReactNode
}

export function ProfileHero({ riotId, isLinkedPlayer, matchCount, isAllTime, mapSplashUrl, agent, rank, rankLabelPrefix, peakRankName, lastTen, compareHref, progressChart, tabs }: ProfileHeroProps) {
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
          className="pointer-events-none absolute inset-y-0 right-0 h-full w-1/2 object-contain object-right opacity-60 [mask-image:linear-gradient(to_right,transparent,black_60%)]"
        />
      )}
      <div className="relative mx-auto max-w-7xl">
      <div className="grid gap-4 p-6 lg:grid-cols-[1fr_24rem]">
      <div className="min-w-0">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="flex items-center gap-3">
          {agent && <AgentIcon iconUrl={agent.iconUrl} name={agent.name} className="size-16 ring-2 ring-primary ring-offset-2 ring-offset-card" />}
          <div>
            <p className="text-[11px] uppercase tracking-wider text-muted-foreground">
              {isLinkedPlayer ? "Your profile" : "Tracked Player"} · {matchCount} Matches {isAllTime ? "all-time" : "this Act"}
            </p>
            <h1 className="font-display text-3xl font-bold">{riotId}</h1>
          </div>
        </div>
        <Link href={compareHref} className={buttonVariants({ variant: "outline" })}>Compare</Link>
      </div>
      <div className="mt-5 flex flex-wrap items-center justify-between gap-4">
        <div className="flex min-w-64 items-center gap-3">
          {rank ? (
            <>
              <RankEmblem iconUrl={rank.iconUrl} name={rank.name} size={56} />
              <div className="min-w-0 flex-1">
                <p className="font-display text-xl font-semibold">{rankLabelPrefix ? `${rankLabelPrefix} · ${rank.name}` : rank.name}</p>
                {rank.rr !== null && <RrProgress rr={rank.rr} tierColour={rank.colour} />}
                {!rank.isPeak && peakRankName && <p className="mt-1 text-xs text-muted-foreground">Peak · {peakRankName}</p>}
              </div>
            </>
          ) : (
            <p className="text-sm text-muted-foreground">not ranked yet</p>
          )}
        </div>
        {isUnderThreshold ? (
          <span className="font-mono text-xs text-muted-foreground">{matchCount}/{RANK_PLACEMENT_MATCHES} to rank</span>
        ) : (
          <div>
            <p className="mb-1 text-[11px] uppercase tracking-wider text-muted-foreground">Last 10</p>
            <ResultPips results={lastTen} />
          </div>
        )}
      </div>
      </div>
      {progressChart}
      </div>
      {tabs && <div className="px-6">{tabs}</div>}
      </div>
    </header>
  )
}
