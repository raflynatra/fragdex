// OPT-IN: not part of `npm test`. Run with `npm run test:perf` (PERF_MATCH_COUNT=200 for a quick wiring check).
// Stats sum per-Match round facts stored on match_players (#115); each page case calls the queries the real page calls.
import { getSquadTrackedPuuids } from "./squads"
import { describe, expect, it } from "vitest";
import { getActProgressMatches } from "./act-progress";
import { getAwards } from "./awards";
import { getCompareAgentsMaps } from "./compare-agents-maps";
import { getPairStats } from "./compare-pairs";
import { getFirstDeaths } from "./compare-stats";
import { getMainAgentIds } from "@/content/cache";
import { limitPlayers } from "@/lib/compare";
import { PROFILE_TABS } from "@/lib/profile";
import { fillMatchPlayerFacts } from "@/worker/normalize/match-player-facts";
import { migrateDatabase, openDatabase } from "./connection";
import { getDirectory } from "./directory";
import { getSyncHealth, listAdminSquads, listFailedJobs } from "./admin-health";
import { findNeedsAttention } from "@/lib/admin-attention";
import { getActSeasonIds } from "./match-filter";
import { getPlayedModes } from "./modes";
import { getProfileHeroData } from "./profile";
import { getProfileAgents } from "./profile-agents";
import { getProfileMapDetail, getProfileMaps } from "./profile-maps";
import { getProfileMatches } from "./profile-matches";
import { getProfileOverviewStats, getRoundImpactStats } from "./profile-stats";
import { getProfileTeammates } from "./profile-teammates";
import { getProfileWeapons } from "./profile-weapons";
import { getRecentMatches } from "./recent-matches";
import { getRecords } from "./records";
import { getProfileStandings } from "./squad-standing";

// NFR-4: "Any page renders in under 1 s on the LAN with ~10 players and ~10,000 Matches".
// Each test times the stats queries one request runs (home, squad, each profile tab, compare) on a synthetic DB: the layout's
// Mode and Act selects, then every Suspense child of the page, repeats included. Change a page's queries, change its case.
const SQUAD_ID = 1; // every stats query below gets this Squad's players, as the /s/<slug> pages do
const PLAYER_COUNT = 10;
const MATCH_COUNT = Number(process.env.PERF_MATCH_COUNT ?? 10_000);
const PARTICIPANTS_PER_MATCH = 10;
const WORST_CASE = process.env.PERF_WORST_CASE === "1";
const ROUNDS_PER_MATCH = 24;
const KILLS_PER_ROUND = 8;
const SEASON_COUNT = 6;
const WEAPON_COUNT = 18; // Valorant's guns
const NFR_4_BUDGET_MS = 1000;
const NOW = Date.parse("2026-11-20T12:00:00Z");

// ponytail: SLOW SETUP (several seconds): ~10k matches, 100k match_players, 240k rounds, ~1.9M kills inserted via raw SQL.
function buildSyntheticDatabase() {
  const { sqlite, db } = openDatabase(":memory:");
  migrateDatabase(db);
  const puuids = Array.from(
    { length: PLAYER_COUNT },
    (_, index) => `puuid-${index}`,
  );
  const insertPlayer = sqlite.prepare(
    "insert into players (puuid, riot_id, region, is_admin) values (?, ?, 'eu', ?)",
  );
  const insertMatch = sqlite.prepare(
    "insert into matches (match_id, queue_id, season_id, map_id, started_at, rounds_played) values (?, 'competitive', ?, ?, ?, ?)",
  );
  const insertTeam = sqlite.prepare(
    "insert into match_teams (match_id, team_id, rounds_won, rounds_lost, won) values (?, ?, ?, ?, ?)",
  );
  const insertMatchPlayer = sqlite.prepare(
    "insert into match_players (match_id, puuid, riot_id, team_id, party_id, agent_id, tier_id, score, kills, deaths, assists, headshots, bodyshots, legshots, damage_dealt, damage_received, performance_score) values (?, ?, ?, ?, 'party', ?, 20, ?, ?, ?, 3, 10, 30, 5, ?, 2000, 100)",
  );
  const insertRound = sqlite.prepare(
    "insert into rounds (match_id, round_no, result, winning_team, first_blood_puuid) values (?, ?, 'Elimination', 'Red', ?)",
  );
  const insertKill = sqlite.prepare(
    "insert into kills (match_id, round_no, time_ms, killer_puuid, victim_puuid, weapon_id, weapon_name, weapon_type, distance_cm) values (?, ?, ?, ?, ?, ?, ?, ?, ?)",
  );
  const insertMmr = sqlite.prepare(
    "insert into mmr_history (puuid, match_id, rr, rr_change, tier_id, season_id, date) values (?, ?, 50, 10, 20, ?, ?)",
  );
  // NFR-4 read literally: 10,000 Matches stored IN TOTAL, each tracked player in ~3,000 of them. Every Match has 10
  // participants, of which a party of 2-4 (avg 3, rotating so each tracked player gets ~30%) are tracked players;
  // the rest are untracked puuids that are not in `players`. PERF_WORST_CASE=1 puts all tracked players in every Match.
  const trackedPuuids = new Set(puuids);
  let partyCursor = 0;
  const participantsForMatch = (matchIndex: number) => {
    if (WORST_CASE) return puuids;
    const party = Array.from(
      { length: 2 + (matchIndex % 3) },
      () => puuids[partyCursor++ % PLAYER_COUNT],
    );
    const others = Array.from(
      { length: PARTICIPANTS_PER_MATCH - party.length },
      (_, slot) => `untracked-${(matchIndex * 7 + slot) % 500}`,
    );
    return [...party, ...others];
  };
  sqlite.transaction(() => {
    sqlite.prepare("insert into squads (id, name, slug, created_at) values (?, 'Perf', 'perf', ?)").run(SQUAD_ID, NOW);
    puuids.forEach((puuid, index) => {
      insertPlayer.run(puuid, `Player${index}#EU`, index === 0 ? 1 : 0);
      sqlite.prepare("insert into squad_players (squad_id, puuid, added_at) values (?, ?, ?)").run(SQUAD_ID, puuid, NOW);
    });
    for (let matchIndex = 0; matchIndex < MATCH_COUNT; matchIndex++) {
      const matchId = `match-${matchIndex}`;
      const seasonId = `season-${Math.floor((matchIndex * SEASON_COUNT) / MATCH_COUNT)}`;
      const startedAt = NOW - (MATCH_COUNT - matchIndex) * 3_600_000;
      insertMatch.run(
        matchId,
        seasonId,
        `map-${matchIndex % 8}`,
        startedAt,
        ROUNDS_PER_MATCH,
      );
      insertTeam.run(matchId, "Red", 13, 11, 1);
      insertTeam.run(matchId, "Blue", 11, 13, 0);
      const participants = participantsForMatch(matchIndex);
      participants.forEach((puuid, index) => {
        const kills = 10 + ((matchIndex + index) % 15);
        insertMatchPlayer.run(
          matchId,
          puuid,
          `${puuid}#EU`,
          index < 5 ? "Red" : "Blue",
          `agent-${(matchIndex + index) % 20}`,
          kills * 25,
          kills,
          12 + (index % 5),
          kills * 140,
        );
        if (trackedPuuids.has(puuid))
          insertMmr.run(puuid, matchId, seasonId, startedAt);
      });
      for (let roundNo = 1; roundNo <= ROUNDS_PER_MATCH; roundNo++) {
        insertRound.run(
          matchId,
          roundNo,
          participants[(matchIndex + roundNo) % PARTICIPANTS_PER_MATCH],
        );
        for (let killIndex = 0; killIndex < KILLS_PER_ROUND; killIndex++) {
          const killNumber = matchIndex * 7 + roundNo * 5 + killIndex;
          const weaponIndex = killNumber % WEAPON_COUNT;
          const isAbilityKill = killNumber % 25 === 0;
          insertKill.run(
            matchId,
            roundNo,
            5000 + killIndex * 4000,
            participants[(roundNo + (killIndex % 3)) % PARTICIPANTS_PER_MATCH], // 3 killers per Round, so multi-kills occur
            participants[
              (roundNo + killIndex + 1 + (killIndex % 3)) %
                PARTICIPANTS_PER_MATCH
            ],
            isAbilityKill ? null : `weapon-${weaponIndex}`,
            isAbilityKill ? null : `Weapon ${weaponIndex}`,
            isAbilityKill ? "Ability" : "Weapon",
            500 + (killNumber % 40) * 100,
          );
        }
      }
    }
  })();
  // Fills the stored round facts (KAST, Clutches, multi-kills, first bloods/deaths) the way ingest does, from the generated kills and rounds.
  for (let matchIndex = 0; matchIndex < MATCH_COUNT; matchIndex++) fillMatchPlayerFacts(db, `match-${matchIndex}`);
  return { db, puuids };
}

function timeInMilliseconds(label: string, run: () => void) {
  const startedAt = performance.now();
  run();
  const elapsedMs = performance.now() - startedAt;
  console.info(`NFR-4 ${label}: ${elapsedMs.toFixed(0)} ms`);
  return elapsedMs;
}

describe("NFR-4: stats queries, scoped to a Squad, stay under 1 s with ~10 players and ~10,000 Matches", () => {
  const setupStartedAt = performance.now();
  const { db, puuids } = buildSyntheticDatabase();
  console.info(
    `NFR-4 synthetic DB generated in ${(performance.now() - setupStartedAt).toFixed(0)} ms`,
  );
  const queueId = "competitive";
  const trackedPuuids = () => getSquadTrackedPuuids(db, SQUAD_ID);
  // Every page and Suspense child resolves Mode and Act itself; returns the newest Act.
  const resolveFilter = () => {
    getPlayedModes(db);
    return getActSeasonIds(db, queueId)[0] ?? null;
  };
  // The Squad layout: ModeSelect, then ActSelect (Acts of every played Mode).
  const runLayoutQueries = () => {
    getPlayedModes(db);
    for (const mode of getPlayedModes(db)) getActSeasonIds(db, mode.value);
  };
  for (const seasonId of ["all", `season-${SEASON_COUNT - 1}`]) {
    describe(`Act ${seasonId}`, () => {
      const timePage = (label: string, runPageQueries: () => void) => {
        const elapsedMs = timeInMilliseconds(`${label} (${seasonId})`, () => {
          runLayoutQueries();
          runPageQueries();
        });
        expect(elapsedMs).toBeLessThan(NFR_4_BUDGET_MS);
      };
      it("home page", () => {
        timePage("home", () => {
          // HomeTitle, Highlights and TrackedPlayerCards share one directory read, the last two one main agents read (React cache)
          resolveFilter();
          // Highlights
          const directory = getDirectory(db, trackedPuuids(), NOW, queueId, seasonId, resolveFilter());
          const mainAgentIds = getMainAgentIds(db, seasonId, queueId, trackedPuuids());
          getAwards(db, trackedPuuids(), NOW, queueId, seasonId, directory, mainAgentIds);
          // TrackedPlayerCards
          resolveFilter();
          // RecentMatches
          resolveFilter();
          getRecentMatches(db, trackedPuuids(), queueId, seasonId);
        });
      });
      it("squad page", () => {
        timePage("squad", () => {
          resolveFilter();
          getAwards(db, trackedPuuids(), NOW, queueId, seasonId);
          getRecords(db, trackedPuuids());
        });
      });
      it.each(PROFILE_TABS)("profile page, %s tab", (tab) => {
        timePage(`profile ${tab}`, () => {
          const squadPuuids = trackedPuuids();
          const newestSeasonId = resolveFilter();
          const directory = getDirectory(db, squadPuuids, NOW, queueId, seasonId, newestSeasonId);
          getProfileHeroData(db, squadPuuids, puuids[0], queueId, seasonId);
          if (tab === "overview") {
            getProfileOverviewStats(db, puuids[0], queueId, seasonId);
            getProfileStandings(db, squadPuuids, NOW, puuids[0], queueId, seasonId, directory);
            getRoundImpactStats(db, puuids[0], queueId, seasonId);
          }
          getActProgressMatches(db, puuids[0], queueId, seasonId);
          const maps = tab === "overview" || tab === "maps" ? getProfileMaps(db, puuids[0], queueId, seasonId) : [];
          if (tab === "overview" || tab === "agents") getProfileAgents(db, puuids[0], queueId, seasonId);
          const selectedMapId = tab === "maps" ? maps[0].mapId : undefined;
          if (selectedMapId) getProfileMapDetail(db, squadPuuids, puuids[0], queueId, seasonId, selectedMapId);
          if (tab === "overview" || tab === "matches" || selectedMapId)
            getProfileMatches(db, squadPuuids, puuids[0], queueId, seasonId, tab === "matches" ? undefined : 5, selectedMapId);
          if (tab === "weapons") {
            const weapons = getProfileWeapons(db, puuids[0], queueId, seasonId);
            expect(weapons.some((weapon) => weapon.kills > 0 && weapon.deaths > 0)).toBe(true);
          }
          getProfileTeammates(db, squadPuuids, puuids[0], queueId, seasonId);
          getMainAgentIds(db, seasonId, queueId, squadPuuids);
        });
      });
      it("compare page (most players it takes)", () => {
        timePage("compare", () => {
          const squadPuuids = trackedPuuids();
          const comparedPuuids = limitPlayers(puuids);
          getDirectory(db, squadPuuids, NOW, queueId, seasonId, resolveFilter());
          getMainAgentIds(db, seasonId, queueId, squadPuuids);
          getCompareAgentsMaps(db, comparedPuuids, queueId, seasonId);
          for (const puuid of comparedPuuids) {
            getProfileOverviewStats(db, puuid, queueId, seasonId);
            getRoundImpactStats(db, puuid, queueId, seasonId);
            getFirstDeaths(db, puuid, queueId, seasonId);
          }
          getPairStats(db, comparedPuuids, queueId, seasonId);
        });
      });
    });
  }
}, 120_000);

describe("NFR-4: the Admin queries stay under 1 s with a year of sync history", () => {
  it("admin page", () => {
    const { sqlite, db } = openDatabase(":memory:");
    migrateDatabase(db);
    const insertJob = sqlite.prepare("insert into sync_jobs (kind, squad_id, key_squad_id, status, error, created_at, finished_at) values ('sync', ?, ?, ?, ?, ?, ?)");
    sqlite.transaction(() => {
      for (let jobIndex = 0; jobIndex < 50_000; jobIndex++) {
        const status = jobIndex % 20 === 0 ? "failed" : "done";
        insertJob.run(null, null, status, status === "failed" ? "boom" : null, NOW - jobIndex * 60_000, NOW - jobIndex * 60_000 + 1000);
      }
    })();
    const elapsedMs = timeInMilliseconds("admin", () => {
      const adminSquads = listAdminSquads(db);
      getSyncHealth(db, NOW);
      findNeedsAttention(adminSquads.map((adminSquad) => ({ id: adminSquad.id, name: adminSquad.name, keyStatus: adminSquad.key?.status ?? null })), listFailedJobs(db, NOW));
    });
    expect(elapsedMs).toBeLessThan(NFR_4_BUDGET_MS);
  });
}, 120_000);
