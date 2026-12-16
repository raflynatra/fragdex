import Link from "next/link"
import { cn } from "cn"
import { RankEmblem } from "@/components/atoms/rank-emblem"
import { ResultPips } from "@/components/atoms/result-pips"
import { RrProgress } from "@/components/atoms/rr-progress"
import type { DirectoryEntry } from "@/db/directory"
import { formatWinPercent, formatRrChange, isUnderRankThreshold, RANK_PLACEMENT_MATCHES } from "@/lib/directory"
import { formatAcs, formatKd } from "@/lib/format-stat"
import { formatAgo } from "@/lib/sync-chip"

export interface PlayerCardProps {
  entry: DirectoryEntry
  /** The viewer's Linked Player: shown as the wide "You" card. */
  isLinkedPlayer: boolean
  href: string
  nowMs: number
  isAllTime: boolean
  mainAgent: { portraitUrl: string | null; name: string } | null
  rank: { name: string; iconUrl: string | null; colour: string | null } | null
  /** e.g. "Peak · V26 · ACT VI" for a past Act. */
  rankLabelPrefix: string | null
}

/** Today's W-L badge, or "last played ..." when the player has no Match today. */
function ActivityLine({ entry, nowMs }: { entry: DirectoryEntry; nowMs: number }) {
  if (entry.today) {
    const { wins, losses, rrChange } = entry.today
    return (
      <span className="rounded-full bg-primary/15 px-2 py-0.5 font-mono text-xs text-primary">
        TODAY {wins}W {losses}L{rrChange !== null && ` ${formatRrChange(rrChange)}`}
      </span>
    )
  }
  return (
    <span className="text-xs text-muted-foreground">
      {entry.lastPlayedAt === null ? "no Matches yet" : `last played ${formatAgo(entry.lastPlayedAt, nowMs)}`}
    </span>
  )
}

export function PlayerCard({ entry, isLinkedPlayer, href, nowMs, isAllTime, mainAgent, rank, rankLabelPrefix }: PlayerCardProps) {
  const isUnderThreshold = isUnderRankThreshold(entry.matchCount)
  return (
    <li className={cn("relative overflow-hidden rounded-lg border border-border bg-card p-4", isLinkedPlayer && "sm:col-span-2")}>
      {mainAgent?.portraitUrl && (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={mainAgent.portraitUrl}
          alt=""
          className="pointer-events-none absolute inset-y-0 right-0 h-full w-1/2 object-contain object-right-bottom opacity-50 [mask-image:linear-gradient(to_right,transparent,black_50%)]"
        />
      )}
      <div className="relative flex items-center gap-2">
        <div>
          <p className="font-display text-lg font-semibold">
            <Link href={href} className="rounded-md outline-none hover:underline focus-visible:ring-2 focus-visible:ring-ring">
              {entry.riotId}
            </Link>
            {isLinkedPlayer && <span className="ml-2 text-sm text-primary">You</span>}
          </p>
          <p className="text-xs text-muted-foreground">
            {mainAgent && `${mainAgent.name} · `}
            {entry.matchCount} Matches {isAllTime ? "all-time" : "this Act"}
          </p>
        </div>
      </div>
      <div className={cn("relative", isUnderThreshold && "opacity-60 grayscale")}>
      <div className="mt-3 flex items-center gap-3">
        {rank ? (
          <>
            <RankEmblem iconUrl={rank.iconUrl} name={rank.name} size={40} />
            <div className="min-w-0 flex-1">
              <p className="text-sm font-medium">{rankLabelPrefix ? `${rankLabelPrefix} · ${rank.name}` : rank.name}</p>
              {entry.rank && entry.rank.rr !== null && <RrProgress rr={entry.rank.rr} tierColour={rank.colour} />}
            </div>
          </>
        ) : (
          <p className="text-sm text-muted-foreground">not ranked yet</p>
        )}
      </div>
      <div className="mt-3 flex items-center justify-between gap-2">
        <ActivityLine entry={entry} nowMs={nowMs} />
        {isUnderThreshold ? (
          <span className="font-mono text-xs text-muted-foreground">{entry.matchCount}/{RANK_PLACEMENT_MATCHES} to rank</span>
        ) : (
          <ResultPips results={entry.lastTen} />
        )}
      </div>
      </div>
      {isLinkedPlayer && (
        <dl className="relative mt-3 grid grid-cols-3 gap-2 text-sm">
          <div><dt className="text-muted-foreground">ACS</dt><dd className="font-mono">{formatAcs(entry.acs)}</dd></div>
          <div><dt className="text-muted-foreground">K/D</dt><dd className="font-mono">{formatKd(entry.kd)}</dd></div>
          <div><dt className="text-muted-foreground">Win%</dt><dd className="font-mono">{formatWinPercent(entry.winPercent)}</dd></div>
        </dl>
      )}
    </li>
  )
}
