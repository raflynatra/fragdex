import { Crown } from "lucide-react"
import Link from "next/link"
import { cn } from "cn"
import { EmptyBox } from "@/components/layout/state-box"
import { AWARD_ROWS } from "@/components/squad/award-rows"
import { HolderIcon, type AgentIcons } from "@/components/squad/holder-icon"
import type { AwardKey } from "@/db/awards"
import { carryParams, profileHref } from "@/lib/act-filter"
import { RANK_PLACEMENT_MATCHES } from "@/lib/directory"
import { formatPoints } from "@/lib/squad-mvp"

export type CabinetRecord = { key: string; title: string; value: string; href: string; context: string }
export type CabinetHolder = {
  puuid: string
  riotId: string
  agentId: string | null
  points: number
  isMvp: boolean
  /** Under 10 Matches in the Mode and Act: shown greyed (only possible for a Record holder, since Awards need 10). */
  isUnranked: boolean
  awards: { key: AwardKey; value: string }[]
  /** 2nd and 3rd Award placements, so every point in the total is explained. */
  placements: { key: AwardKey; place: "2nd" | "3rd" }[]
  records: CabinetRecord[]
}

const labelClassName = "text-[11px] font-semibold uppercase tracking-wider text-muted-foreground"

/** Trophy cabinet: one card per player holding anything, Awards and Records each under their own label. Players under 10 Matches are listed greyed below. */
export function TrophyCabinet({ squadSlug, holders, unranked, query, agentIcons, cardUrls }: {
  squadSlug: string
  holders: CabinetHolder[]
  unranked: { puuid: string; riotId: string; matchCount: number }[]
  query: string
  agentIcons: AgentIcons
  cardUrls: Map<string, string>
}) {
  const carded = new Set(holders.map((holder) => holder.puuid))
  const unrankedWithoutCard = unranked.filter((player) => !carded.has(player.puuid))
  return (
    <div className="space-y-4">
      {holders.length === 0 ? (
        <EmptyBox message="Nothing held yet" hint={`Awards need at least 3 players with ${RANK_PLACEMENT_MATCHES} Matches in this Mode and Act. Records appear once the squad has a Competitive Match.`} />
      ) : (
        <ul aria-label="Trophy cabinet cards" className="grid gap-4 md:grid-cols-2">
          {holders.map((holder) => (
            <li key={holder.puuid} data-muted={holder.isUnranked || undefined} className={cn("flex flex-col gap-3 rounded-lg border bg-card p-4", holder.isMvp ? "border-amber-400/40 md:col-span-2" : "border-border", holder.isUnranked && "opacity-60")}>
              <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                <Link href={carryParams(profileHref(squadSlug, holder.riotId), new URLSearchParams(query))} className="inline-flex min-w-0 items-center gap-1.5 font-display text-xl font-semibold hover:underline max-md:min-h-11 rounded-sm outline-none focus-visible:ring-2 focus-visible:ring-ring">
                  <HolderIcon player={holder} cardUrl={cardUrls.get(holder.puuid)} agentIcons={agentIcons} />
                  <span className="truncate">{holder.riotId}</span>
                </Link>
                {holder.isMvp && <span className="inline-flex items-center gap-1 text-sm font-semibold text-amber-400"><Crown aria-hidden className="size-4" />Squad MVP</span>}
                <span className="ml-auto text-sm tabular-nums text-muted-foreground">{holder.points > 0 ? formatPoints(holder.points) : "Records only"}</span>
              </div>
              {holder.placements.length > 0 && (
                <p data-testid="placements" className="text-xs text-muted-foreground">{holder.placements.map((placement) => `${placement.place} ${AWARD_ROWS[placement.key].name}`).join(" · ")}</p>
              )}
              {holder.awards.length > 0 && (
                <section aria-label={`Awards held by ${holder.riotId}`} className="space-y-1.5">
                  <h3 className={labelClassName}>Awards</h3>
                  <ul className={cn("grid gap-x-6 gap-y-1.5 text-sm", holder.isMvp ? "sm:grid-cols-2 lg:grid-cols-3" : "sm:grid-cols-2 md:grid-cols-1 lg:grid-cols-2")}>
                    {holder.awards.map((award) => {
                      const row = AWARD_ROWS[award.key]
                      return (
                        <li key={award.key} className="flex items-center justify-between gap-2">
                          <span className="inline-flex min-w-0 items-center gap-1.5 font-semibold text-amber-400"><row.icon aria-hidden className="size-4 shrink-0" />{row.name}</span>
                          <span className="font-mono tabular-nums">{award.value}</span>
                        </li>
                      )
                    })}
                  </ul>
                </section>
              )}
              {holder.records.length > 0 && (
                <section aria-label={`Records held by ${holder.riotId}`} className={cn("space-y-1.5", holder.awards.length > 0 && "border-t border-border pt-3")}>
                  <h3 className={labelClassName}>Records</h3>
                  <ul className="space-y-1.5 text-sm">
                    {holder.records.map((record) => (
                      <li key={record.key}>
                        <Link href={record.href} className="flex flex-wrap items-baseline justify-between gap-x-3 hover:underline max-md:min-h-11 max-md:items-center rounded-sm outline-none focus-visible:ring-2 focus-visible:ring-ring">
                          <span className="max-sm:basis-full"><span className="font-display font-semibold text-amber-400">{record.value}</span> <span className="text-muted-foreground">{record.title}</span></span>
                          <span className="text-xs text-muted-foreground max-sm:basis-full">{record.context}</span>
                        </Link>
                      </li>
                    ))}
                  </ul>
                </section>
              )}
            </li>
          ))}
        </ul>
      )}
      {unrankedWithoutCard.length > 0 && (
        <section aria-label="Not ranked yet" className="space-y-1">
          <h3 className={labelClassName}>Not ranked yet</h3>
          <ul className="flex flex-wrap gap-x-4 gap-y-1 text-sm text-muted-foreground">
            {unrankedWithoutCard.map((player) => <li key={player.puuid}>{player.riotId}: {player.matchCount}/{RANK_PLACEMENT_MATCHES} Matches</li>)}
          </ul>
        </section>
      )}
    </div>
  )
}
