import Link from "next/link"
import { requireSquadAccess } from "@/lib/squad-access"
import { AWARD_ROWS } from "@/components/squad/award-rows"
import { openDatabase } from "@/db/connection"
import { getSquadTrackedPuuids } from "@/db/squads"
import { getAwards, type AwardKey } from "@/db/awards"
import { getActSeasonIds } from "@/db/match-filter"
import { getPlayedModes } from "@/db/modes"
import { carryParams, resolveAct, squadHref, resolveMode } from "@/lib/act-filter"
import { currentTimeMs } from "@/lib/directory"
import { ScrollCue } from "@/components/atoms/scroll-cue"
import { getSquadDirectory, getSquadMainAgentIds } from "./squad-reads"

const HIGHLIGHT_KEYS: AwardKey[] = ["topFragger", "climber", "winner"]

/** Home "Highlights": Top Fragger, Climber and Winner (A-5); each links to the Squad page. Renders nothing until Awards exist. */
export async function Highlights({ params, searchParams }: { params: Promise<{ squadSlug: string }>; searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const { act: rawAct, mode: rawMode } = await searchParams
  const { squadSlug } = await params
  const { squadId } = await requireSquadAccess(squadSlug)
  const nowMs = currentTimeMs()
  const { sqlite, db } = openDatabase()
  const trackedPuuids = getSquadTrackedPuuids(db, squadId)
  const queueId = resolveMode(rawMode, getPlayedModes(db).map((mode) => mode.value))
  const actSeasonIds = getActSeasonIds(db, queueId)
  const seasonId = resolveAct(rawAct, actSeasonIds)
  const entries = getSquadDirectory(squadId, queueId, seasonId, actSeasonIds[0] ?? null)
  const { awards } = getAwards(db, trackedPuuids, nowMs, queueId, seasonId, entries, getSquadMainAgentIds(squadId, queueId, seasonId))
  sqlite.close()
  const highlights = awards.filter((award) => HIGHLIGHT_KEYS.includes(award.key) && award.holders.length > 0)
  if (highlights.length === 0) return null

  const carriedParams = new URLSearchParams()
  if (typeof rawMode === "string") carriedParams.set("mode", rawMode)
  if (typeof rawAct === "string") carriedParams.set("act", rawAct)
  return (
    <section aria-label="Highlights" className="mb-6">
      <ScrollCue snap className="sm:overflow-visible sm:pr-0 sm:[mask-image:none]">
        <ul className="flex gap-3">
          {highlights.map((award) => {
            const row = AWARD_ROWS[award.key]
            return (
              <li key={award.key} className="min-w-64 flex-1 sm:min-w-0">
                <Link href={carryParams(`${squadHref(squadSlug)}/squad`, carriedParams)} className="block h-full rounded-lg border border-border bg-card p-4 hover:bg-muted/40">
                  <span className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-amber-400"><row.icon aria-hidden className="size-4" />{row.name}</span>
                  <span className="mt-1 block truncate font-display text-xl font-semibold">{award.holders.map((holder) => holder.riotId).join(", ")}</span>
                  <span className="block text-sm text-muted-foreground">{award.value === null ? "" : row.format(award.value)} · {row.stat}</span>
                </Link>
              </li>
            )
          })}
        </ul>
      </ScrollCue>
    </section>
  )
}
