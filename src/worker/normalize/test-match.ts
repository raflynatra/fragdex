/** Synthetic Match builder shared by normalize and Sync tests. */
const ref = (index: number) => ({ puuid: `p${index}`, name: `N${index}`, tag: "T", team: index % 2 ? "Blue" : "Red" })

/** Small synthetic Match: `realRounds` played, `paddedRounds` fake Surrendered ones appended. */
export function buildMatch(matchId: string, { realRounds = 2, paddedRounds = 0 } = {}) {
  const roundStats = (index: number) => Array.from({ length: 10 }, (_, playerIndex) => ({
    player: ref(playerIndex),
    stats: { score: 0, kills: 0, headshots: 0, bodyshots: 0, legshots: 0 },
    economy: {
      loadout_value: 1000 * (index + 1), remaining: playerIndex,
      weapon: playerIndex === 0 ? { id: "w1", name: "Vandal", type: "Rifle" } : null,
      armor: playerIndex === 0 ? { id: "arm1", name: "Heavy" } : null,
    },
    damage_events: [],
  }))
  return {
    metadata: {
      match_id: matchId, queue: { id: "competitive", name: "Competitive", mode_type: "Standard" },
      season: { id: "s1", short: "e1a1" }, map: { id: "m1", name: "Ascent" },
      started_at: "2026-11-25T15:36:55.304Z", game_length_in_ms: 1000, is_completed: true,
      mvp: null, region: "eu", platform: "PC", game_version: "v1",
    },
    teams: ["Red", "Blue"].map((teamId) => ({ team_id: teamId, rounds: { won: 1, lost: 1 }, won: teamId === "Red", mvp: null, placement: null })),
    players: Array.from({ length: 10 }, (_, index) => ({
      puuid: `p${index}`, name: `N${index}`, tag: "T", team_id: ref(index).team, party_id: null,
      agent: { id: "a1", name: "Jett" }, tier: { id: 12, name: "Gold 1" },
      stats: { score: 100, kills: 5, deaths: 4, assists: 3, headshots: 1, bodyshots: 2, legshots: 3, damage: { dealt: 700, received: 600 } },
      behavior: { afk_rounds: 0 },
    })),
    rounds: [
      ...Array.from({ length: realRounds }, (_, index) => ({
        id: index, result: index === 0 ? "Detonate" : "Elimination", winning_team: "Red", winning_team_role: index === 0 ? "Attacker" : "Defender",
        ceremony: "CeremonyClutch", ceremony_player: ref(0), ceremony_team: null, first_blood: ref(1),
        plant: index === 0 ? { round_time_in_ms: 40000, site: "A", location: { x: 0, y: 0 }, player: ref(0) } : null,
        defuse: index === 1 ? { round_time_in_ms: 80000, location: { x: 0, y: 0 }, player: ref(2) } : null,
        stats: roundStats(index),
      })),
      ...Array.from({ length: paddedRounds }, (_, index) => ({
        id: realRounds + index, result: "Surrendered", winning_team: "Red", winning_team_role: null,
        ceremony: null, ceremony_player: null, ceremony_team: null, first_blood: null, plant: null, defuse: null, stats: roundStats(0),
      })),
    ],
    kills: [
      // 3-4-5 triangle: killer at (0,0), victim at (300,400) => 500 cm
      {
        round: 0, time_in_round_in_ms: 5000, killer: ref(0), victim: ref(1), assistants: [ref(2), ref(4)],
        weapon: { id: "w1", name: "Vandal", type: "Rifle" }, location: { x: 300, y: 400 },
        player_locations: [{ player: ref(0), location: { x: 0, y: 0 } }],
      },
      // environment kill: no weapon, killer position missing
      {
        round: 1, time_in_round_in_ms: 7000, killer: ref(2), victim: ref(3), assistants: [],
        weapon: null, location: { x: 1, y: 1 }, player_locations: [],
      },
    ].slice(0, realRounds),
  }
}
