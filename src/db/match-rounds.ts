import { asc, eq } from "drizzle-orm"
import { getContent } from "@/content/cache"
import type { openDatabase } from "./connection"
import type { MatchDetail } from "./match-detail"
import { classifyBuy, type BuyType } from "./match-economy"
import { kills, roundEconomy, rounds } from "./schema"

type Db = ReturnType<typeof openDatabase>["db"]

/**
 * Q3 / M-6: a Round that ends on the timer has `result` "" (empty string). Evidence: the owner's backfilled DB holds
 * 60 such Rounds in 50 competitive Matches, all with no plant, ceremony CeremonyDefault and a winning team set.
 * "Surrendered" is a separate end type and is NOT timer expiry.
 */
export const TIMER_EXPIRY_RESULT = ""

export type RoundEndType = "Elimination" | "Defuse" | "Detonate" | "Timer" | "Surrendered" | "Unknown"

export function classifyRoundEnd(result: string | null): RoundEndType {
  if (result === TIMER_EXPIRY_RESULT) return "Timer"
  if (result === "Elimination" || result === "Defuse" || result === "Detonate" || result === "Surrendered") return result
  return "Unknown"
}

/** `?round=N`: a whole number within 1..roundsPlayed, else Round 1. */
export function parseRoundParam(raw: string | string[] | undefined, roundsPlayed: number): number {
  const roundNo = typeof raw === "string" && /^\d+$/.test(raw) ? Number(raw) : 0
  return roundNo >= 1 && roundNo <= roundsPlayed ? roundNo : 1
}

export interface StripRound { roundNo: number; endType: RoundEndType; squadWon: boolean }
export interface KillFeedEntry {
  timeMs: number
  killer: string | null
  victim: string | null
  weaponName: string | null
  weaponImageUrl: string | null
  assistants: string[]
}
export interface TeamBuy { loadout: number | null; buyType: BuyType | null }
export interface RoundDetail {
  roundNo: number
  endType: RoundEndType
  squadWon: boolean
  plantSite: string | null
  plantMs: number | null
  defuseMs: number | null
  /** Squad Team's score vs enemy after this Round. */
  scoreAfter: [number, number]
  squadBuy: TeamBuy
  enemyBuy: TeamBuy
  kills: KillFeedEntry[]
}
export interface MatchRounds { strip: StripRound[]; selected: RoundDetail | null }

const mean = (values: number[]) => (values.length ? values.reduce((sum, value) => sum + value, 0) / values.length : null)

/** Rounds tab data; padded Surrendered Rounds (past roundsPlayed) are excluded. */
export function getMatchRounds(db: Db, match: MatchDetail, selectedRoundNo: number): MatchRounds {
  const [squadTeam, enemyTeam] = match.teams
  const riotIdByPuuid = new Map(match.teams.flatMap((team) => team.players.map((teamPlayer) => [teamPlayer.puuid, teamPlayer.riotId] as const)))
  const roundRows = db.select().from(rounds).where(eq(rounds.matchId, match.matchId)).orderBy(asc(rounds.roundNo)).all()
    .filter((roundRow) => roundRow.roundNo <= match.roundsPlayed)
  const strip = roundRows.map((roundRow): StripRound => ({
    roundNo: roundRow.roundNo, endType: classifyRoundEnd(roundRow.result), squadWon: roundRow.winningTeam === squadTeam.teamId,
  }))
  const selectedRow = roundRows.find((roundRow) => roundRow.roundNo === selectedRoundNo)
  if (!selectedRow) return { strip, selected: null }

  const squadWins = strip.filter((stripRound) => stripRound.roundNo <= selectedRoundNo && stripRound.squadWon).length
  const squadPuuids = new Set(squadTeam.players.map((teamPlayer) => teamPlayer.puuid))
  const enemyPuuids = new Set(enemyTeam.players.map((teamPlayer) => teamPlayer.puuid))
  const loadouts: { squad: number[]; enemy: number[] } = { squad: [], enemy: [] }
  for (const economyRow of db.select().from(roundEconomy).where(eq(roundEconomy.matchId, match.matchId)).all()) {
    if (economyRow.roundNo !== selectedRoundNo || economyRow.loadoutValue === null) continue
    if (squadPuuids.has(economyRow.puuid)) loadouts.squad.push(economyRow.loadoutValue)
    else if (enemyPuuids.has(economyRow.puuid)) loadouts.enemy.push(economyRow.loadoutValue)
  }
  const teamBuy = (values: number[]): TeamBuy => {
    const loadout = mean(values)
    return { loadout, buyType: loadout === null ? null : classifyBuy(selectedRoundNo, loadout) }
  }
  const nameOf = (puuid: string | null) => (puuid ? (riotIdByPuuid.get(puuid) ?? "Unknown") : null)
  const killFeed = db.select().from(kills).where(eq(kills.matchId, match.matchId)).orderBy(asc(kills.timeMs), asc(kills.id)).all()
    .filter((killRow) => killRow.roundNo === selectedRoundNo)
    .map((killRow): KillFeedEntry => ({
      timeMs: killRow.timeMs,
      killer: nameOf(killRow.killerPuuid),
      victim: nameOf(killRow.victimPuuid),
      weaponName: killRow.weaponName,
      weaponImageUrl: killRow.weaponId ? (getContent(db, "weapon", killRow.weaponId)?.imageUrl ?? null) : null,
      assistants: (killRow.assistantPuuids ?? []).map((puuid) => nameOf(puuid) ?? "Unknown"),
    }))
  return {
    strip,
    selected: {
      roundNo: selectedRoundNo,
      endType: classifyRoundEnd(selectedRow.result),
      squadWon: selectedRow.winningTeam === squadTeam.teamId,
      plantSite: selectedRow.plantSite,
      plantMs: selectedRow.plantMs,
      defuseMs: selectedRow.defuseMs,
      scoreAfter: [squadWins, selectedRoundNo - squadWins],
      squadBuy: teamBuy(loadouts.squad),
      enemyBuy: teamBuy(loadouts.enemy),
      kills: killFeed,
    },
  }
}
