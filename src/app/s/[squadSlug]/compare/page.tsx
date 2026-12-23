import { requireSquadAccess } from "@/lib/squad-access"
import { EmptyBox } from "@/components/layout/state-box"
import { getPlayerCardUrls } from "@/db/player-cards"
import { getActLabel, getContent, getContentName, getMainAgentIds } from "@/content/cache"
import { openDatabase } from "@/db/connection"
import { getSquadTrackedPuuids } from "@/db/squads"
import { getPairStats } from "@/db/compare-pairs"
import { getCompareAgentsMaps } from "@/db/compare-agents-maps"
import { getFirstDeaths } from "@/db/compare-stats"
import { getDirectory } from "@/db/directory"
import { getActSeasonIds } from "@/db/match-filter"
import { getPlayedModes } from "@/db/modes"
import { lookupProfile } from "@/db/profile"
import { getProfileOverviewStats, getRoundImpactStats } from "@/db/profile-stats"
import { matchHref, profileHref, resolveAct, resolveMode } from "@/lib/act-filter"
import { compareHref, limitPlayers, MIN_COMPARE_PLAYERS, parsePlayersParam, type DuelValues } from "@/lib/compare"
import { currentTimeMs } from "@/lib/directory"
import { ChipRow } from "./chip-row"
import { PairList, type PairRow } from "./pair-list"
import { CompareLegend, StatTable, type ComparePlayer } from "./stat-table"
import { SectionHeading } from "@/components/atoms/section-heading"

// Reads search params per request; nothing to prerender.
export const instant = false;

export default async function ComparePage(props: PageProps<"/s/[squadSlug]/compare">) {
  const { squadSlug } = await props.params;
  const { act: rawAct, mode: rawMode, players: rawPlayers } = await props.searchParams;
  const { squadId } = await requireSquadAccess(squadSlug)
  const { sqlite, db } = openDatabase()
  const trackedPuuids = getSquadTrackedPuuids(db, squadId)
  const carriedParams = new URLSearchParams()
  if (typeof rawMode === "string") carriedParams.set("mode", rawMode)
  if (typeof rawAct === "string") carriedParams.set("act", rawAct)

  // Unknown, removed and duplicate players drop silently (an old Riot ID resolves to the current one); first 5 kept.
  const selectedPuuids: string[] = []
  const selectedRiotIds = new Map<string, string>()
  for (const segment of parsePlayersParam(rawPlayers)) {
    let lookup = lookupProfile(db, trackedPuuids, segment)
    if (lookup.kind === "redirect") lookup = lookupProfile(db, trackedPuuids, lookup.riotId.replace("#", "-"))
    if (lookup.kind !== "found") continue
    selectedPuuids.push(lookup.puuid)
    selectedRiotIds.set(lookup.puuid, lookup.riotId)
  }
  const puuids = limitPlayers(selectedPuuids)

  const queueId = resolveMode(rawMode, getPlayedModes(db).map((mode) => mode.value))
  const actSeasonIds = getActSeasonIds(db, queueId)
  const seasonId = resolveAct(rawAct, actSeasonIds)
  const directory = getDirectory(db, trackedPuuids, currentTimeMs(), queueId, seasonId, actSeasonIds[0] ?? null)
  const mainAgentIds = getMainAgentIds(db, seasonId, queueId, trackedPuuids)
  const cardUrls = getPlayerCardUrls(db, puuids)
  const actLabel = seasonId !== "all" && seasonId !== null ? getActLabel(db, seasonId) : null

  const agentsMapsByPuuid = new Map((puuids.length < MIN_COMPARE_PLAYERS ? [] : getCompareAgentsMaps(db, puuids, queueId, seasonId)).map((entry) => [entry.puuid, entry]))
  const comparePlayers: ComparePlayer[] = puuids.length < MIN_COMPARE_PLAYERS ? [] : puuids.map((puuid) => {
    const entry = directory.find((candidate) => candidate.puuid === puuid)!
    const hasMatches = entry.matchCount > 0
    const overview = hasMatches ? getProfileOverviewStats(db, puuid, queueId, seasonId) : null
    const roundImpact = hasMatches ? getRoundImpactStats(db, puuid, queueId, seasonId) : null
    const values: DuelValues = {
      matches: hasMatches ? entry.matchCount : null,
      winPercent: entry.winPercent,
      acs: overview?.acs.value ?? null,
      performanceScore: overview?.performanceScore.value ?? null,
      kd: overview?.kd.value ?? null,
      adr: overview?.adr.value ?? null,
      hsPercent: overview?.hsPercent.value ?? null,
      kast: overview?.kast.value ?? null,
      firstBloods: roundImpact?.firstBloods ?? null,
      firstDeaths: hasMatches ? getFirstDeaths(db, puuid, queueId, seasonId) : null,
      clutchesWon: roundImpact?.clutchesWon ?? null,
    }
    const agentId = mainAgentIds.get(puuid)
    const agentRow = agentId ? getContent(db, "agent", agentId) : null
    const tierRow = entry.rank ? getContent(db, "tier", String(entry.rank.tierId)) : null
    return {
      riotId: entry.riotId,
      profileHref: `${profileHref(squadSlug, entry.riotId)}${carriedParams.size ? `?${carriedParams}` : ""}`,
      picture: cardUrls.has(puuid) ? { name: entry.riotId, url: cardUrls.get(puuid)! } : agentRow ? { name: agentRow.name ?? "?", url: agentRow.iconUrl } : null,
      rank: entry.rank ? { name: getContentName(db, "tier", String(entry.rank.tierId)) ?? "Ranked", iconUrl: tierRow?.imageUrl ?? null } : null,
      values,
      topAgents: agentsMapsByPuuid.get(puuid)?.topAgents ?? [],
      maps: agentsMapsByPuuid.get(puuid)?.maps ?? [],
    }
  })
  const riotIdOf = (puuid: string) => directory.find((candidate) => candidate.puuid === puuid)!.riotId
  const matchQuery = carriedParams.size ? `?${carriedParams}` : ""
  const pairRows: PairRow[] = puuids.length < MIN_COMPARE_PLAYERS ? [] : getPairStats(db, puuids, queueId, seasonId).map((pair) => {
    const toViews = (latest: typeof pair.together.latest) => latest.map((match) => ({
      matchId: match.matchId,
      href: `${matchHref(squadSlug, match.matchId)}${matchQuery}`,
      mapName: (match.mapId && getContentName(db, "map", match.mapId)) || match.mapId || "Unknown map",
      dateLabel: new Date(match.startedAt).toLocaleDateString("en-GB"),
      result: match.result,
    }))
    return {
      key: `${pair.a}:${pair.b}`,
      aRiotId: riotIdOf(pair.a),
      bRiotId: riotIdOf(pair.b),
      together: { ...pair.together, latest: toViews(pair.together.latest) },
      headToHead: { ...pair.headToHead, latest: toViews(pair.headToHead.latest) },
    }
  })
  const isPeakRank = directory.some((entry) => puuids.includes(entry.puuid) && entry.rank?.isPeak)
  sqlite.close()

  const selectedRiotIdList = puuids.map((puuid) => selectedRiotIds.get(puuid)!)
  const chips = selectedRiotIdList.map((riotId) => ({
    riotId,
    removeHref: compareHref(squadSlug, selectedRiotIdList.filter((other) => other !== riotId), carriedParams),
  }))
  const addOptions = directory.filter((entry) => !puuids.includes(entry.puuid))
    .map((entry) => ({ riotId: entry.riotId, href: compareHref(squadSlug, [...selectedRiotIdList, entry.riotId], carriedParams) }))

  return (
    <div className="space-y-4 px-4 py-4 sm:px-6 sm:py-6">
      <SectionHeading as="h1">Compare</SectionHeading>
      <ChipRow chips={chips} addOptions={addOptions} />
      {puuids.length >= MIN_COMPARE_PLAYERS && <CompareLegend />}
      {puuids.length < MIN_COMPARE_PLAYERS ? (
        <EmptyBox message="Add a friend to compare" hint="Pick at least two Tracked Players with + add." />
      ) : (
        <>
          <StatTable players={comparePlayers} rankLabelPrefix={isPeakRank ? `Peak${actLabel ? ` · ${actLabel}` : ""}` : null} />
          <PairList pairs={pairRows} />
        </>
      )}
    </div>
  )
}
