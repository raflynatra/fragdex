import { z } from "zod"

// Only fields the app uses (docs/api/api-contracts.md). Unknown fields are stripped here;
// the raw JSON is stored whole by the worker (ADR-4).

const playerRef = z.object({ puuid: z.string(), name: z.string(), tag: z.string(), team: z.string() })
const idName = z.object({ id: z.string().nullable(), name: z.string().nullable() })
const location = z.object({ x: z.number(), y: z.number() })
const weapon = z.object({ id: z.string().nullable(), name: z.string().nullable(), type: z.string().nullable() })

export const accountSchema = z.object({
  status: z.number(),
  data: z.object({
    puuid: z.string(), region: z.string(), name: z.string(), tag: z.string(),
    // Decoration only, so a missing or odd card never fails the lookup. guid, not uuid: card ids don't carry an RFC version digit.
    card: z.object({ id: z.guid() }).optional().catch(undefined),
  }),
})

const roundPlayerStats = z.object({
  player: playerRef,
  stats: z.object({
    score: z.number(), kills: z.number(), headshots: z.number(), bodyshots: z.number(), legshots: z.number(),
  }),
  economy: z.object({
    loadout_value: z.number(), remaining: z.number(), weapon: weapon.nullable(), armor: idName.nullable(),
  }),
  damage_events: z.array(z.object({
    player: playerRef, damage: z.number(), headshots: z.number(), bodyshots: z.number(), legshots: z.number(),
  })),
})

export const matchSchema = z.object({
  metadata: z.object({
    match_id: z.string(),
    queue: z.object({ id: z.string(), name: z.string().nullable(), mode_type: z.string() }),
    season: z.object({ id: z.string(), short: z.string() }),
    map: z.object({ id: z.string(), name: z.string() }),
    started_at: z.string(),
    game_length_in_ms: z.number(),
    is_completed: z.boolean(),
    mvp: playerRef.nullable(),
    region: z.string(),
    platform: z.string(),
    game_version: z.string(),
  }),
  teams: z.array(z.object({
    team_id: z.string(),
    rounds: z.object({ won: z.number(), lost: z.number() }),
    won: z.boolean(),
    mvp: playerRef.nullable(),
    placement: z.number().nullable(),
  })),
  players: z.array(z.object({
    puuid: z.string(), name: z.string(), tag: z.string(), team_id: z.string(), party_id: z.string().nullable(),
    agent: z.object({ id: z.string(), name: z.string() }),
    tier: z.object({ id: z.number(), name: z.string() }),
    stats: z.object({
      score: z.number(), kills: z.number(), deaths: z.number(), assists: z.number(),
      headshots: z.number(), bodyshots: z.number(), legshots: z.number(),
      damage: z.object({ dealt: z.number(), received: z.number() }),
    }),
    behavior: z.object({ afk_rounds: z.number() }),
    performance: z.object({ score: z.number().nullable() }).nullish(), // absent before 13.06
  })),
  rounds: z.array(z.object({
    id: z.number(),
    result: z.string(),
    winning_team: z.string(),
    winning_team_role: z.string().nullable(),
    ceremony: z.string().nullable(),
    ceremony_player: playerRef.nullable(),
    ceremony_team: z.string().nullable(),
    first_blood: playerRef.nullable(),
    plant: z.object({ round_time_in_ms: z.number(), site: z.string().nullable(), location, player: playerRef }).nullable(),
    defuse: z.object({ round_time_in_ms: z.number(), location, player: playerRef }).nullable(),
    stats: z.array(roundPlayerStats),
  })),
  kills: z.array(z.object({
    round: z.number(),
    time_in_round_in_ms: z.number(),
    killer: playerRef,
    victim: playerRef,
    assistants: z.array(playerRef),
    weapon: weapon.nullable(),
    location,
    player_locations: z.array(z.object({ player: playerRef, location })),
  })),
})

export const matchesSchema = z.object({ status: z.number(), data: z.array(matchSchema) })

export const mmrHistorySchema = z.object({
  status: z.number(),
  data: z.object({
    account: z.object({ name: z.string(), tag: z.string(), puuid: z.string() }),
    history: z.array(z.object({
      match_id: z.string(),
      rr: z.number(), last_change: z.number(), rr_before_update: z.number(), elo: z.number(),
      tier: z.object({ id: z.number(), name: z.string() }),
      tier_before_update: z.object({ id: z.number(), name: z.string() }),
      season: z.object({ id: z.string(), short: z.string() }),
      date: z.string(),
      map: z.object({ id: z.string(), name: z.string() }),
      queue_id: z.string(),
      is_placement_match: z.boolean(),
      afk_penalty: z.number(), rr_penalty: z.number(), refunded_rr: z.number(),
    })),
  }),
})

export type Account = z.infer<typeof accountSchema>["data"]
export type HenrikMatch = z.infer<typeof matchSchema>
export type MmrHistory = z.infer<typeof mmrHistorySchema>["data"]
