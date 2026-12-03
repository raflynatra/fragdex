import { eq } from "drizzle-orm"
import type { openDatabase } from "./connection"
import type { MatchDetail } from "./match-detail"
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
  /** Squad Team's buy type, from its mean loadout; null when unknown. */
  buyType: BuyType | null
  squadWon: boolean
}

export interface MatchEconomy {
  rounds: EconomyRound[]
  /** Squad Team's Rounds won of played per buy type. */
  tiles: Record<BuyType, { won: number; played: number }>
}

const mean = (values: number[]) => (values.length ? values.reduce((sum, value) => sum + value, 0) / values.length : null)

/** Economy tab data. A Team's Round buy type is its mean per-player loadout value (loadout_value is the only economy data the API gives). */
export function getMatchEconomy(db: Db, match: MatchDetail): MatchEconomy {
  const [squadTeam, enemyTeam] = match.teams
  const squadPuuids = new Set(squadTeam.players.map((teamPlayer) => teamPlayer.puuid))
  const enemyPuuids = new Set(enemyTeam.players.map((teamPlayer) => teamPlayer.puuid))
  const loadoutsByRound = new Map<number, { squad: number[]; enemy: number[] }>()
  for (const economyRow of db.select().from(roundEconomy).where(eq(roundEconomy.matchId, match.matchId)).all()) {
    if (economyRow.loadoutValue === null) continue
    const roundLoadouts = loadoutsByRound.get(economyRow.roundNo) ?? { squad: [], enemy: [] }
    if (squadPuuids.has(economyRow.puuid)) roundLoadouts.squad.push(economyRow.loadoutValue)
    else if (enemyPuuids.has(economyRow.puuid)) roundLoadouts.enemy.push(economyRow.loadoutValue)
    loadoutsByRound.set(economyRow.roundNo, roundLoadouts)
  }

  const tiles = Object.fromEntries(BUY_TYPES.map((buyType) => [buyType, { won: 0, played: 0 }])) as MatchEconomy["tiles"]
  const economyRounds = db.select().from(rounds).where(eq(rounds.matchId, match.matchId)).all()
    .filter((roundRow) => roundRow.roundNo <= match.roundsPlayed) // never padded Surrendered Rounds
    .sort((first, second) => first.roundNo - second.roundNo)
    .map((roundRow): EconomyRound => {
      const roundLoadouts = loadoutsByRound.get(roundRow.roundNo)
      const squadLoadout = mean(roundLoadouts?.squad ?? [])
      const squadWon = roundRow.winningTeam === squadTeam.teamId
      const buyType = squadLoadout === null ? null : classifyBuy(roundRow.roundNo, squadLoadout)
      if (buyType) {
        tiles[buyType].played += 1
        if (squadWon) tiles[buyType].won += 1
      }
      return { roundNo: roundRow.roundNo, squadLoadout, enemyLoadout: mean(roundLoadouts?.enemy ?? []), buyType, squadWon }
    })
  return { rounds: economyRounds, tiles }
}
