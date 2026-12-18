import { and, eq, inArray } from "drizzle-orm"
import type { openDatabase } from "./connection"
import { playerMatchFilter } from "./match-filter"
import { matches, matchPlayers, matchTeams, players } from "./schema"

type Db = ReturnType<typeof openDatabase>["db"]

/** W-L of one pair or Stack; draws (equal Rounds) count as neither. */
export interface WinLoss { wins: number; losses: number }

export interface TeammateRow {
  puuid: string
  riotId: string
  /** Played Together: counted Matches where both were in the same Party (non-null equal `party_id`). */
  matchesTogether: number
  together: WinLoss
  /** Head-to-Head: counted Matches where they were on opposing Teams, W-L from this player's side. */
  headToHead: WinLoss
}

export interface StackRow {
  /** Every other member of the Stack (the viewing player is implied). */
  members: { puuid: string; riotId: string }[]
  matches: number
  record: WinLoss
}

const stackLabel = (stack: StackRow) => stack.members.map((member) => member.riotId).join(" + ")
const winPercent = ({ wins, losses }: WinLoss) => (wins + losses > 0 ? (wins / (wins + losses)) * 100 : null)
export const togetherWinPercent = (row: TeammateRow) => winPercent(row.together)

/**
 * Pair rows and Stacks of `puuid` among active Tracked Players, over counted Matches of the Mode and Act.
 * A row exists for each Tracked Player with at least one Played Together or Head-to-Head Match, sorted by Matches together
 * (then Head-to-Head Matches, then Riot ID). A Stack is the exact set of 2+ Tracked Players sharing a Party in a Match:
 * a trio Match adds to each of its pairs' Played Together and only to the trio's Stack. Stacks list those containing `puuid`.
 */
export function getProfileTeammates(db: Db, trackedPuuids: string[], puuid: string, queueId: string, seasonId: string | "all" | null): { teammates: TeammateRow[]; stacks: StackRow[] } {
  const own = db.select({ matchId: matchPlayers.matchId, teamId: matchPlayers.teamId, partyId: matchPlayers.partyId }).from(matchPlayers)
    .innerJoin(matches, eq(matches.matchId, matchPlayers.matchId))
    .where(and(eq(matchPlayers.puuid, puuid), playerMatchFilter(queueId, seasonId))).all()
  if (!own.length) return { teammates: [], stacks: [] }
  const matchIds = own.map((row) => row.matchId)
  const ownByMatch = new Map(own.map((row) => [row.matchId, row]))
  const others = db.select({ matchId: matchPlayers.matchId, puuid: matchPlayers.puuid, riotId: players.riotId, teamId: matchPlayers.teamId, partyId: matchPlayers.partyId })
    .from(matchPlayers).innerJoin(players, and(eq(players.puuid, matchPlayers.puuid), inArray(players.puuid, trackedPuuids)))
    .where(inArray(matchPlayers.matchId, matchIds)).all()
  const results = new Map(db.select().from(matchTeams).where(inArray(matchTeams.matchId, matchIds)).all()
    .map((team) => [`${team.matchId}:${team.teamId}`, team]))
  const outcome = (matchId: string, teamId: string, record: WinLoss) => {
    const team = results.get(`${matchId}:${teamId}`)
    if (!team || team.roundsWon === team.roundsLost) return
    if (team.won) record.wins++
    else record.losses++
  }

  const rowsByPuuid = new Map<string, TeammateRow>()
  const rowFor = (other: { puuid: string; riotId: string }) => {
    let row = rowsByPuuid.get(other.puuid)
    if (!row) rowsByPuuid.set(other.puuid, row = { puuid: other.puuid, riotId: other.riotId, matchesTogether: 0, together: { wins: 0, losses: 0 }, headToHead: { wins: 0, losses: 0 } })
    return row
  }
  const stacks = new Map<string, StackRow>()
  for (const [matchId, matchOthers] of Map.groupBy(others, (other) => other.matchId)) {
    const mine = ownByMatch.get(matchId)!
    const partyMates = matchOthers.filter((other) => other.puuid !== puuid && mine.partyId !== null && other.partyId === mine.partyId)
    for (const mate of partyMates) {
      const row = rowFor(mate)
      row.matchesTogether++
      outcome(matchId, mine.teamId, row.together)
    }
    for (const opponent of matchOthers.filter((other) => other.teamId !== mine.teamId)) outcome(matchId, mine.teamId, rowFor(opponent).headToHead)
    if (partyMates.length) {
      const sorted = [...partyMates].sort((left, right) => (left.puuid < right.puuid ? -1 : 1))
      const key = sorted.map((mate) => mate.puuid).join("|")
      const stack = stacks.get(key) ?? { members: sorted.map(({ puuid: memberPuuid, riotId }) => ({ puuid: memberPuuid, riotId })), matches: 0, record: { wins: 0, losses: 0 } }
      stack.matches++
      outcome(matchId, mine.teamId, stack.record)
      stacks.set(key, stack)
    }
  }
  // Rows from Head-to-Head only still count: a Tracked Player met on the other Team is listed with 0 together.
  const headToHeadMatches = (row: TeammateRow) => row.headToHead.wins + row.headToHead.losses
  return {
    teammates: [...rowsByPuuid.values()].sort((left, right) => right.matchesTogether - left.matchesTogether || headToHeadMatches(right) - headToHeadMatches(left) || (left.riotId < right.riotId ? -1 : 1)),
    stacks: [...stacks.values()].sort((left, right) => right.matches - left.matches || (stackLabel(left) < stackLabel(right) ? -1 : 1)),
  }
}
