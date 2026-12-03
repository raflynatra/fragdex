import { eq } from "drizzle-orm"
import type { openDatabase } from "./connection"
import type { MatchDetail } from "./match-detail"
import { squadSideOf, swapBeforeFlags } from "./match-rounds"
import { roundEconomy, rounds } from "./schema"

type Db = ReturnType<typeof openDatabase>["db"]

export type BuyType = "Pistol" | "Eco" | "Half" | "Full"
export const BUY_TYPES: BuyType[] = ["Pistol", "Eco", "Half", "Full"]

/** A-3: Rounds 1 and 13 are Pistol whatever the value; else Eco under 1,500, Half 1,500-3,899, Full 3,900+. */
export function classifyBuy(roundNo: number, loadoutValue: number): BuyType {
  if (roundNo === 1 || roundNo === 13) return "Pistol"
  if (loadoutValue < 1500) return "Eco"
  return loadoutValue < 3900 ? "Half" : "Full"
}

export interface EconomyRound {
  roundNo: number
  /** Mean loadout value per player (players with a value only); null when the Team has none. */
  squadLoadout: number | null
  enemyLoadout: number | null
  /** Buy type of the squad Team's mean loadout (chart table only; tiles are per player); null when unknown. */
  buyType: BuyType | null
  squadWon: boolean
  /** The squad's side flips before this Round (halftime / overtime swap), from the stored round sides. */
  swapBefore: boolean
}

export interface MatchEconomy {
  rounds: EconomyRound[]
  /** Tracked Players' player-Rounds won of played per buy type (each player's own loadout). */
  tiles: Record<BuyType, { won: number; played: number }>
}

const mean = (values: number[]) => (values.length ? values.reduce((sum, value) => sum + value, 0) / values.length : null)

/**
 * Economy tab data.
 * Tiles: docs classify buy type per player-Round by that player's own loadout_value (A-3). The docs do not say whether
 * tiles count the squad's Tracked Players or the whole Team; chosen: the Tracked Players in the Match (the same players
 * as "Your squad in this match"), because the page is "your squad" and this gives each tracked player's win rate per buy
 * type. Enemies and non-tracked teammates are ignored. A player-Round is won when that player's Team won the Round.
 * A null loadout means no data for that player-Round, so it is skipped everywhere (Pistol included).
 * Bars: mean loadout per player for both Teams per Round. No loadout data at all (older Matches) gives no Rounds.
 */
export function getMatchEconomy(db: Db, match: MatchDetail): MatchEconomy {
  const [squadTeam, enemyTeam] = match.teams
  const squadPuuids = new Set(squadTeam.players.map((teamPlayer) => teamPlayer.puuid))
  const enemyPuuids = new Set(enemyTeam.players.map((teamPlayer) => teamPlayer.puuid))
  const teamIdByTrackedPuuid = new Map(
    match.squad.map((trackedPlayer) => [trackedPlayer.puuid, squadPuuids.has(trackedPlayer.puuid) ? squadTeam.teamId : enemyTeam.teamId]),
  )
  const loadoutsByRound = new Map<number, { squad: number[]; enemy: number[]; tracked: { teamId: string; loadout: number }[] }>()
  for (const economyRow of db.select().from(roundEconomy).where(eq(roundEconomy.matchId, match.matchId)).all()) {
    if (economyRow.loadoutValue === null) continue
    const roundLoadouts = loadoutsByRound.get(economyRow.roundNo) ?? { squad: [], enemy: [], tracked: [] }
    if (squadPuuids.has(economyRow.puuid)) roundLoadouts.squad.push(economyRow.loadoutValue)
    else if (enemyPuuids.has(economyRow.puuid)) roundLoadouts.enemy.push(economyRow.loadoutValue)
    const trackedTeamId = teamIdByTrackedPuuid.get(economyRow.puuid)
    if (trackedTeamId) roundLoadouts.tracked.push({ teamId: trackedTeamId, loadout: economyRow.loadoutValue })
    loadoutsByRound.set(economyRow.roundNo, roundLoadouts)
  }
  const tiles = Object.fromEntries(BUY_TYPES.map((buyType) => [buyType, { won: 0, played: 0 }])) as MatchEconomy["tiles"]
  if (!loadoutsByRound.size) return { rounds: [], tiles }

  const roundRows = db.select().from(rounds).where(eq(rounds.matchId, match.matchId)).all()
    .filter((roundRow) => roundRow.roundNo <= match.roundsPlayed) // never padded Surrendered Rounds
    .sort((first, second) => first.roundNo - second.roundNo)
  const swapFlags = swapBeforeFlags(roundRows.map((roundRow) => squadSideOf(roundRow.winningTeamRole, roundRow.winningTeam === squadTeam.teamId)))
  const economyRounds = roundRows
    .map((roundRow, index): EconomyRound => {
      const roundLoadouts = loadoutsByRound.get(roundRow.roundNo)
      const squadLoadout = mean(roundLoadouts?.squad ?? [])
      for (const trackedLoadout of roundLoadouts?.tracked ?? []) {
        const tile = tiles[classifyBuy(roundRow.roundNo, trackedLoadout.loadout)]
        tile.played += 1
        if (roundRow.winningTeam === trackedLoadout.teamId) tile.won += 1
      }
      return {
        roundNo: roundRow.roundNo,
        squadLoadout,
        enemyLoadout: mean(roundLoadouts?.enemy ?? []),
        buyType: squadLoadout === null ? null : classifyBuy(roundRow.roundNo, squadLoadout),
        squadWon: roundRow.winningTeam === squadTeam.teamId,
        swapBefore: swapFlags[index],
      }
    })
  return { rounds: economyRounds, tiles }
}
