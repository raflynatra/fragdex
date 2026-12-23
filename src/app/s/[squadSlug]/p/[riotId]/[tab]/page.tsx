import { notFound, redirect } from "next/navigation"
import { requireSquadAccess } from "@/lib/squad-access"
import { EmptyBox } from "@/components/layout/state-box"
import { getPlayerCardUrls } from "@/db/player-cards"
import { getActLabel, getContent, getContentName, getMainAgentIds } from "@/content/cache"
import { openDatabase } from "@/db/connection"
import { getLinkedPlayer, getSquadTrackedPuuids } from "@/db/squads"
import { getDirectory } from "@/db/directory"
import { getActSeasonIds } from "@/db/match-filter"
import { getProfileHeroData, lookupProfile } from "@/db/profile"
import { getPlayedModes } from "@/db/modes"
import { getActProgressMatches } from "@/db/act-progress"
import { deriveActProgress, tierIdOfElo } from "@/lib/act-progress"
import { getProfileMatches } from "@/db/profile-matches"
import { getProfileMapDetail, getProfileMaps } from "@/db/profile-maps"
import { getProfileAgents } from "@/db/profile-agents"
import { getProfileTeammates } from "@/db/profile-teammates"
import { getProfileWeapons } from "@/db/profile-weapons"
import { getProfileStandings } from "@/db/squad-standing"
import { getProfileOverviewStats, getRoundImpactStats } from "@/db/profile-stats"
import { carryParams, profileHref, resolveAct, resolveMode, squadHref } from "@/lib/act-filter"
import { currentTimeMs } from "@/lib/directory"
import { isProfileTab, PROFILE_TABS, type ProfileTab } from "@/lib/profile"
import { Pagination } from "@/components/data-table/pagination"
import { filterMatches, type MatchFilter } from "@/lib/profile-matches"
import { paginate, parsePage } from "@/lib/paginate"
import { LatestMatches, MatchesList, type MatchRowView } from "../matches-list"
import { MatchFilters } from "../match-filters"
import { MapsTable } from "../maps-table"
import { MapDetail } from "../map-detail"
import { ActProgressChart } from "../act-progress-chart"
import { AgentsTable } from "../agents-table"
import { OverviewStatCards } from "../overview-stat-cards"
import { ProfileHero } from "../profile-hero"
import { TabNav } from "@/components/layout/tab-nav"
import { RoundImpactStrip } from "../round-impact-strip"
import { PlaysWith, TeammatesTable } from "../teammates-table"
import { WeaponsTable } from "../weapons-table"
import { TopMaps } from "../top-maps"
import { TopAgents } from "../top-agents"

const PROFILE_TAB_LABELS: Record<ProfileTab, string> = {
  overview: "Overview", matches: "Matches", agents: "Agents", maps: "Maps", weapons: "Weapons", teammates: "Teammates",
}

// Reads params per request; nothing to prerender.
export const instant = false;

export default async function ProfileTabPage(props: PageProps<"/s/[squadSlug]/p/[riotId]/[tab]">) {
  const { squadSlug, riotId: riotIdSegment, tab } = await props.params;
  const { act: rawAct, mode: rawMode, map: rawMap, result: rawResult, agent: rawAgent, page: rawPage } = await props.searchParams;
  if (!isProfileTab(tab)) notFound()
  const { squadId, user } = await requireSquadAccess(squadSlug)
  const { sqlite, db } = openDatabase()
  const trackedPuuids = getSquadTrackedPuuids(db, squadId)
  const linkedPuuid = getLinkedPlayer(db, squadId, user.id)
  const carriedParams = new URLSearchParams()
  if (typeof rawMode === "string") carriedParams.set("mode", rawMode)
  if (typeof rawAct === "string") carriedParams.set("act", rawAct)
  const query = carryParams("", carriedParams)

  const lookup = lookupProfile(db, trackedPuuids, riotIdSegment)
  if (lookup.kind !== "found") {
    sqlite.close()
    if (lookup.kind === "redirect") redirect(`${profileHref(squadSlug, lookup.riotId)}/${tab}${query}`)
    notFound()
  }

  const queueId = resolveMode(rawMode, getPlayedModes(db).map((mode) => mode.value))
  const actSeasonIds = getActSeasonIds(db, queueId)
  const seasonId = resolveAct(rawAct, actSeasonIds)
  const directory = getDirectory(db, trackedPuuids, currentTimeMs(), queueId, seasonId, actSeasonIds[0] ?? null)
  const entry = directory.find((candidate) => candidate.puuid === lookup.puuid)!
  const heroData = getProfileHeroData(db, trackedPuuids, lookup.puuid, queueId, seasonId)
  const overviewStats = tab === "overview" && entry.matchCount > 0 ? getProfileOverviewStats(db, lookup.puuid, queueId, seasonId) : null
  const standings = overviewStats ? getProfileStandings(db, trackedPuuids, currentTimeMs(), lookup.puuid, queueId, seasonId, directory) : null
  const roundImpact = overviewStats ? getRoundImpactStats(db, lookup.puuid, queueId, seasonId) : null
  const actProgress = entry.matchCount > 0 ? deriveActProgress(getActProgressMatches(db, lookup.puuid, queueId, seasonId)) : []
  const maps = tab === "overview" || tab === "maps" ? getProfileMaps(db, lookup.puuid, queueId, seasonId) : []
  const agents = tab === "overview" || tab === "agents" ? getProfileAgents(db, lookup.puuid, queueId, seasonId) : []
  const selectedMap = maps.find((candidate) => candidate.mapId === rawMap) ?? maps[0]
  const mapDetail = tab === "maps" && selectedMap ? getProfileMapDetail(db, trackedPuuids, lookup.puuid, queueId, seasonId, selectedMap.mapId) : null
  // Matches tab: all Matches, then the filters, then one page of 20. Other tabs: their own few Matches.
  const allMatches = tab === "overview" || tab === "matches" || mapDetail
    ? getProfileMatches(db, trackedPuuids, lookup.puuid, queueId, seasonId, tab === "matches" ? undefined : 5, mapDetail ? selectedMap!.mapId : undefined)
    : []
  const matchFilter: MatchFilter = { result: typeof rawResult === "string" ? rawResult : undefined, mapId: typeof rawMap === "string" ? rawMap : undefined, agentId: typeof rawAgent === "string" ? rawAgent : undefined }
  const filteredMatches = tab === "matches" ? filterMatches(allMatches, matchFilter) : allMatches
  const matchesPage = tab === "matches" ? paginate(filteredMatches, parsePage(rawPage)) : null
  const namedOptions = (kind: "map" | "agent", ids: (string | null)[]) => [...new Set(ids.filter((id): id is string => Boolean(id)))]
    .map((id) => ({ value: id, label: getContent(db, kind, id)?.name ?? id }))
    .sort((left, right) => left.label.localeCompare(right.label))
  const matchFilterOptions = tab === "matches" ? { maps: namedOptions("map", allMatches.map((match) => match.mapId)), agents: namedOptions("agent", allMatches.map((match) => match.agentId)) } : null
  const matchRows: MatchRowView[] = tab === "overview" || tab === "matches" || mapDetail
    ? (matchesPage ? matchesPage.items : allMatches).map((match) => {
        const matchMap = match.mapId ? getContent(db, "map", match.mapId) : null
        const agent = match.agentId ? getContent(db, "agent", match.agentId) : null
        const partyIcons = match.partyTeammates.map((teammate) => {
          const teammateAgent = teammate.agentId ? getContent(db, "agent", teammate.agentId) : null
          return { puuid: teammate.puuid, name: teammateAgent?.name ?? "Teammate", iconUrl: teammateAgent?.iconUrl ?? null }
        })
        return { ...match, partyIcons, mapName: matchMap?.name ?? match.mapId ?? "Unknown map", mapImageUrl: matchMap?.imageUrl ?? null, agentName: agent?.name ?? "Unknown agent", agentIconUrl: agent?.iconUrl ?? null }
      })
    : []
  const mapDetailView = mapDetail && {
    ...mapDetail,
    agents: mapDetail.agents.map((agentRecord) => {
      const agentContent = getContent(db, "agent", agentRecord.agentId)
      return { ...agentRecord, name: agentContent?.name ?? "Unknown agent", iconUrl: agentContent?.iconUrl ?? null }
    }),
  }
  const weapons = tab === "weapons" ? getProfileWeapons(db, lookup.puuid, queueId, seasonId) : []
  const { teammates, stacks } = getProfileTeammates(db, trackedPuuids, lookup.puuid, queueId, seasonId)
  const actLabel = seasonId !== "all" && seasonId !== null ? getActLabel(db, seasonId) : null

  const mainAgentIds = getMainAgentIds(db, seasonId, queueId, trackedPuuids)
  const mainAgentId = mainAgentIds.get(lookup.puuid)
  const agentRow = mainAgentId ? getContent(db, "agent", mainAgentId) : null
  const tierRow = entry.rank ? getContent(db, "tier", String(entry.rank.tierId)) : null
  const mapRow = heroData.lastMatch?.mapId ? getContent(db, "map", heroData.lastMatch.mapId) : null
  const tierNames: Record<number, string> = {}
  if (actProgress.length > 1) {
    const elos = actProgress.map((point) => point.elo)
    for (let tierId = tierIdOfElo(Math.min(...elos) - 20); tierId <= tierIdOfElo(Math.max(...elos) + 20) + 1; tierId++) {
      const tierName = getContentName(db, "tier", String(tierId))
      if (tierName) tierNames[tierId] = tierName
    }
  }
  const cardUrls = getPlayerCardUrls(db, [lookup.puuid, ...teammates.map((teammate) => teammate.puuid)])
  const teammateIconUrls: Record<string, string | null> = {} // the player card, else the main agent
  const teammateRanks: Record<string, { name: string; iconUrl: string | null } | null> = {}
  if (tab === "overview" || tab === "teammates") for (const teammate of teammates) {
    const teammateAgentId = mainAgentIds.get(teammate.puuid)
    teammateIconUrls[teammate.puuid] = cardUrls.get(teammate.puuid) ?? (teammateAgentId ? (getContent(db, "agent", teammateAgentId)?.iconUrl ?? null) : null)
    const teammateTierId = directory.find((candidate) => candidate.puuid === teammate.puuid)?.rank?.tierId
    const teammateTier = teammateTierId ? getContent(db, "tier", String(teammateTierId)) : null
    teammateRanks[teammate.puuid] = teammateTier ? { name: teammateTier.name ?? "Rank", iconUrl: teammateTier.imageUrl } : null
  }
  const peakRankName = heroData.peakTierId ? getContentName(db, "tier", String(heroData.peakTierId)) : null
  const rankName = entry.rank ? (getContentName(db, "tier", String(entry.rank.tierId)) ?? "Ranked") : null
  sqlite.close()

  const segment = lookup.riotId.replace("#", "-")
  const { tabCounts } = heroData
  const profileTabCounts: Partial<Record<ProfileTab, number>> = { matches: tabCounts.matches, agents: tabCounts.agents, maps: tabCounts.maps, weapons: tabCounts.weapons, teammates: teammates.length } // Overview has no count
  const tabCount = tab === "overview" ? null : tab === "teammates" ? teammates.length : tabCounts[tab]
  return (
    <div className="space-y-4 p-6">
      <ProfileHero
        riotId={lookup.riotId}
        isLinkedPlayer={lookup.puuid === linkedPuuid}
        matchCount={entry.matchCount}
        isAllTime={seasonId === "all"}
        mapSplashUrl={mapRow?.imageUrl ?? null}
        agent={agentRow ? { name: agentRow.name ?? "?", iconUrl: agentRow.iconUrl, portraitUrl: agentRow.imageUrl } : null}
        cardUrl={cardUrls.get(lookup.puuid) ?? null}
        rank={entry.rank && rankName ? {
          name: rankName,
          iconUrl: tierRow?.imageUrl ?? null,
          colour: (tierRow?.extra as { color?: string | null } | null)?.color ?? null,
          rr: entry.rank.rr,
          isPeak: entry.rank.isPeak,
        } : null}
        rankLabelPrefix={entry.rank?.isPeak ? `Peak${actLabel ? ` · ${actLabel}` : ""}` : null}
        peakRankName={peakRankName}
        lastTen={entry.lastTen}
        compareHref={carryParams(`${squadHref(squadSlug)}/compare?players=${encodeURIComponent(segment)}`, carriedParams)}
        tabs={<TabNav ariaLabel="Profile sections" activeKey={tab} items={PROFILE_TABS.map((profileTab) => ({ key: profileTab, label: PROFILE_TAB_LABELS[profileTab], href: `${profileHref(squadSlug, lookup.riotId)}/${profileTab}${query}`, count: profileTabCounts[profileTab] }))} />}
      />
      {/* ponytail: other tab contents arrive with S21-S28. */}
      {tab === "overview" && entry.matchCount > 0 && (
        <div className="space-y-4 lg:space-y-6">
          {overviewStats && <OverviewStatCards stats={overviewStats} standings={standings} matchCount={entry.matchCount} />}
          {roundImpact && <RoundImpactStrip stats={roundImpact} />}
          <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_20rem] lg:gap-6">
            <div className="min-w-0 space-y-4 lg:space-y-6">
              {actProgress.length > 1 && <ActProgressChart points={actProgress} tierNames={tierNames} />}
              {matchRows.length > 0 && <LatestMatches squadSlug={squadSlug} matches={matchRows} query={query} matchesHref={`${profileHref(squadSlug, lookup.riotId)}/matches${query}`} />}
            </div>
            <aside className="grid min-w-0 content-start gap-4 sm:grid-cols-2 lg:grid-cols-1">
              {agents.length > 0 && <TopAgents agents={agents} agentsHref={`${profileHref(squadSlug, lookup.riotId)}/agents${query}`} />}
              {maps.length > 0 && <TopMaps maps={maps} />}
              <PlaysWith teammates={teammates} iconUrls={teammateIconUrls} />
            </aside>
          </div>
        </div>
      )}
      {tab === "matches" && matchFilterOptions && tabCount !== 0 && <MatchFilters maps={matchFilterOptions.maps} agents={matchFilterOptions.agents} />}
      {tab === "matches" && matchRows.length > 0 && matchesPage && (
        <>
          <MatchesList squadSlug={squadSlug} matches={matchRows} filteredMatches={filteredMatches} query={query} />
          <Pagination paging={matchesPage} hrefFor={(pageNumber) => {
            const pageParams = new URLSearchParams(carriedParams)
            for (const [paramName, paramValue] of Object.entries({ result: matchFilter.result, map: matchFilter.mapId, agent: matchFilter.agentId })) if (paramValue) pageParams.set(paramName, paramValue)
            if (pageNumber > 1) pageParams.set("page", String(pageNumber))
            return `${profileHref(squadSlug, lookup.riotId)}/matches${pageParams.size ? `?${pageParams}` : ""}`
          }} />
        </>
      )}
      {tab === "matches" && tabCount !== 0 && matchRows.length === 0 && <EmptyBox message="No Matches match these filters" hint="Change or clear a filter." />}
      {tab === "maps" && selectedMap && mapDetailView && (
        <div className="flex flex-col gap-4">
          <MapsTable maps={maps} selectedMapId={selectedMap.mapId} query={query} riotHref={`${profileHref(squadSlug, lookup.riotId)}/maps`} />
          <MapDetail squadSlug={squadSlug} map={selectedMap} detail={mapDetailView} matches={matchRows} query={query} matchesHref={`${profileHref(squadSlug, lookup.riotId)}/matches${query}`} />
        </div>
      )}
      {tab === "teammates" && teammates.length > 0 && <TeammatesTable squadSlug={squadSlug} teammates={teammates} stacks={stacks} query={query} iconUrls={teammateIconUrls} ranks={teammateRanks} />}
      {tab === "agents" && agents.length > 0 && <AgentsTable agents={agents} />}
      {tab === "weapons" && weapons.length > 0 && <WeaponsTable weapons={weapons} />}
      {tabCount === 0 || (tab === "overview" && entry.matchCount === 0) ? (
        <EmptyBox message={`No ${tab === "overview" ? "Matches" : tab} in ${actLabel ?? (seasonId === "all" ? "All-time" : "this Act")} yet`} hint="Play a Match or switch Act → All-time." />
      ) : null}
    </div>
  )
}
