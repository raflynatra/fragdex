import { sql } from "drizzle-orm"
import {
  blob,
  index,
  integer,
  primaryKey,
  real,
  sqliteTable,
  text,
  uniqueIndex,
} from "drizzle-orm/sqlite-core"

// Timestamps are epoch milliseconds. Booleans are 0/1 integers.

export const players = sqliteTable("players", {
  puuid: text("puuid").primaryKey(),
  riotId: text("riot_id").notNull(),
  region: text("region").notNull(),
  isAdmin: integer("is_admin", { mode: "boolean" }).notNull().default(false), // legacy: only read once, when the Operator claims the migrated Squad
  // Derived (ADR-007): "active" while any Squad has an active squad_players row; "removed" (removedAt = latest removal) otherwise. Sync, Backfill and purge read it.
  status: text("status", { enum: ["active", "removed"] })
    .notNull()
    .default("active"),
  removedAt: integer("removed_at"),
  backfillCursor: integer("backfill_cursor"),
  backfillDoneAt: integer("backfill_done_at"),
  cardId: text("card_id"), // in-game player card (valorant-api playercards id); null = none known, show the main agent
  cardCheckedAt: integer("card_checked_at"), // last card lookup, successful or not
})

export const playerAliases = sqliteTable("player_aliases", {
  riotId: text("riot_id").primaryKey(), // lower-cased
  puuid: text("puuid")
    .notNull()
    .references(() => players.puuid),
  lastSeenAt: integer("last_seen_at").notNull(),
})

export const rawMatches = sqliteTable("raw_matches", {
  matchId: text("match_id").primaryKey(),
  apiVersion: text("api_version").notNull(),
  fetchedAt: integer("fetched_at").notNull(),
  jsonGzip: blob("json_gzip", { mode: "buffer" }).notNull(),
})

export const matches = sqliteTable(
  "matches",
  {
    matchId: text("match_id").primaryKey(),
    queueId: text("queue_id").notNull(),
    modeType: text("mode_type"),
    seasonId: text("season_id"),
    mapId: text("map_id"),
    gameVersion: text("game_version"),
    startedAt: integer("started_at").notNull(),
    lengthMs: integer("length_ms"),
    roundsPlayed: integer("rounds_played").notNull(),
    endedBySurrender: integer("ended_by_surrender", { mode: "boolean" })
      .notNull()
      .default(false),
    isRemake: integer("is_remake", { mode: "boolean" }).notNull().default(false),
    isCustom: integer("is_custom", { mode: "boolean" }).notNull().default(false),
    mvpPuuid: text("mvp_puuid"),
  },
  (table) => [
    index("matches_queue_season_started_idx").on(table.queueId, table.seasonId, table.startedAt),
  ],
)

export const matchTeams = sqliteTable(
  "match_teams",
  {
    matchId: text("match_id")
      .notNull()
      .references(() => matches.matchId, { onDelete: "cascade" }),
    teamId: text("team_id").notNull(),
    roundsWon: integer("rounds_won").notNull(),
    roundsLost: integer("rounds_lost").notNull(),
    won: integer("won", { mode: "boolean" }).notNull(),
    mvpPuuid: text("mvp_puuid"),
  },
  (table) => [primaryKey({ columns: [table.matchId, table.teamId] })],
)

export const matchPlayers = sqliteTable(
  "match_players",
  {
    matchId: text("match_id")
      .notNull()
      .references(() => matches.matchId, { onDelete: "cascade" }),
    puuid: text("puuid").notNull(),
    riotId: text("riot_id").notNull(),
    teamId: text("team_id").notNull(),
    partyId: text("party_id"),
    agentId: text("agent_id"),
    tierId: integer("tier_id"),
    score: integer("score").notNull(),
    kills: integer("kills").notNull(),
    deaths: integer("deaths").notNull(),
    assists: integer("assists").notNull(),
    headshots: integer("headshots").notNull(),
    bodyshots: integer("bodyshots").notNull(),
    legshots: integer("legshots").notNull(),
    damageDealt: integer("damage_dealt").notNull(),
    damageReceived: integer("damage_received").notNull(),
    afkRounds: integer("afk_rounds"),
    performanceScore: real("performance_score"), // null before 13.06
    // Per-Match round facts, filled by normalize from kills and rounds so stats only SUM them (NFR-4, ADR 004 amendment).
    // All null together = not computed yet; stats then derive them from kills and rounds at query time.
    kastRounds: integer("kast_rounds"),
    clutchesPlayed: integer("clutches_played"),
    clutchesWon: integer("clutches_won"),
    firstBloods: integer("first_bloods"),
    firstDeaths: integer("first_deaths"),
    threeKills: integer("three_kills"), // Rounds with exactly 3 / 4 / 5+ Kills on opponents
    fourKills: integer("four_kills"),
    fiveKills: integer("five_kills"),
    attackRoundsWon: integer("attack_rounds_won"), // Rounds with a known side (winning_team_role), for the Maps tab
    attackRoundsPlayed: integer("attack_rounds_played"),
    defenseRoundsWon: integer("defense_rounds_won"),
    defenseRoundsPlayed: integer("defense_rounds_played"),
  },
  (table) => [
    primaryKey({ columns: [table.matchId, table.puuid] }),
    index("match_players_puuid_match_idx").on(table.puuid, table.matchId),
    index("match_players_match_party_idx").on(table.matchId, table.partyId),
    // Tiny: only Matches whose round facts are not stored yet, so "is any left?" is a constant-time probe.
    index("match_players_uncomputed_facts_idx").on(table.kastRounds).where(sql`${table.kastRounds} is null`),
  ],
)

export const rounds = sqliteTable(
  "rounds",
  {
    matchId: text("match_id")
      .notNull()
      .references(() => matches.matchId, { onDelete: "cascade" }),
    roundNo: integer("round_no").notNull(),
    result: text("result"),
    winningTeam: text("winning_team"),
    winningTeamRole: text("winning_team_role"), // "Attacker" | "Defender" | "None"
    ceremony: text("ceremony"),
    ceremonyPuuid: text("ceremony_puuid"),
    firstBloodPuuid: text("first_blood_puuid"),
    plantSite: text("plant_site"),
    planterPuuid: text("planter_puuid"),
    plantMs: integer("plant_ms"),
    defuserPuuid: text("defuser_puuid"),
    defuseMs: integer("defuse_ms"),
  },
  (table) => [primaryKey({ columns: [table.matchId, table.roundNo] })],
)

export const roundEconomy = sqliteTable(
  "round_economy",
  {
    matchId: text("match_id")
      .notNull()
      .references(() => matches.matchId, { onDelete: "cascade" }),
    roundNo: integer("round_no").notNull(),
    puuid: text("puuid").notNull(),
    loadoutValue: integer("loadout_value"),
    remaining: integer("remaining"),
    weaponId: text("weapon_id"),
    armorId: text("armor_id"),
  },
  (table) => [primaryKey({ columns: [table.matchId, table.roundNo, table.puuid] })],
)

export const kills = sqliteTable(
  "kills",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    matchId: text("match_id")
      .notNull()
      .references(() => matches.matchId, { onDelete: "cascade" }),
    roundNo: integer("round_no").notNull(),
    timeMs: integer("time_ms").notNull(),
    killerPuuid: text("killer_puuid"),
    victimPuuid: text("victim_puuid"),
    weaponId: text("weapon_id"),
    weaponName: text("weapon_name"),
    weaponType: text("weapon_type"),
    distanceCm: integer("distance_cm"),
    assistantPuuids: text("assistant_puuids", { mode: "json" }).$type<string[]>(),
  },
  (table) => [
    index("kills_match_round_time_idx").on(table.matchId, table.roundNo, table.timeMs),
    index("kills_killer_match_idx").on(table.killerPuuid, table.matchId), // Weapons tab and hero counts read one killer's kills
    index("kills_victim_match_idx").on(table.victimPuuid, table.matchId), // Weapons tab counts one player's deaths
  ],
)

// Keyed by player and Match: a shared Match has one `matches` row and one row per Tracked Player here.
export const mmrHistory = sqliteTable(
  "mmr_history",
  {
    puuid: text("puuid")
      .notNull()
      .references(() => players.puuid, { onDelete: "cascade" }),
    matchId: text("match_id").notNull(), // no FK: RR rows can outlive/precede derived Match rows
    rr: integer("rr"),
    rrChange: integer("rr_change"),
    rrBefore: integer("rr_before"),
    elo: integer("elo"),
    tierId: integer("tier_id"),
    tierBeforeId: integer("tier_before_id"),
    seasonId: text("season_id"),
    date: integer("date").notNull(),
    isPlacement: integer("is_placement", { mode: "boolean" }).notNull().default(false),
  },
  (table) => [
    primaryKey({ columns: [table.puuid, table.matchId] }),
    index("mmr_history_puuid_date_idx").on(table.puuid, table.date),
  ],
)

export const content = sqliteTable(
  "content",
  {
    kind: text("kind", { enum: ["agent", "map", "tier", "weapon", "season"] }).notNull(),
    id: text("id").notNull(),
    name: text("name"),
    iconUrl: text("icon_url"),
    imageUrl: text("image_url"),
    extra: text("extra", { mode: "json" }),
    gameVersion: text("game_version"),
  },
  (table) => [primaryKey({ columns: [table.kind, table.id] })],
)

export const syncJobs = sqliteTable(
  "sync_jobs",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    kind: text("kind", { enum: ["sync", "backfill", "purge", "add_player", "remove_player", "verify_key", "delete_squad"] }).notNull(),
    puuid: text("puuid"), // target of remove_player
    squadId: integer("squad_id"), // the Squad of a sync (only its active players), add_player and remove_player; null = a scheduled sync of every active player
    keySquadId: integer("key_squad_id"), // the Squad whose API Key the job last used (ADR-007: job rows carry the key used); never the key itself
    // add_player: the Riot ID and region to resolve (ADR 005).
    payload: text("payload", { mode: "json" }).$type<{ riotId: string; region: string } | null>(),
    status: text("status", { enum: ["pending", "running", "done", "failed"] })
      .notNull()
      .default("pending"),
    progress: text("progress", { mode: "json" }).$type<{
      page: number
      matchesSaved: number
    } | null>(),
    error: text("error"),
    createdAt: integer("created_at").notNull(),
    finishedAt: integer("finished_at"),
  },
  (table) => [index("sync_jobs_status_created_idx").on(table.status, table.createdAt)],
)

// Auth tables (ADR-006). Shapes follow Better Auth's core schema; the TS keys are the library's field names, so don't rename them.
// Sessions live in `sessions` (database sessions, never a stateless cookie): tests seed rows, sign-out deletes them.
export const users = sqliteTable("users", {
  id: text("id").primaryKey(),
  name: text("name").notNull(),
  email: text("email").notNull().unique(),
  emailVerified: integer("email_verified", { mode: "boolean" }).notNull().default(false),
  avatar: text("avatar"),
  canCreateSquads: integer("can_create_squads", { mode: "boolean" }).notNull().default(false),
  createdAt: integer("created_at", { mode: "timestamp_ms" }).notNull(),
  updatedAt: integer("updated_at", { mode: "timestamp_ms" }).notNull(),
})

export const sessions = sqliteTable(
  "sessions",
  {
    id: text("id").primaryKey(),
    userId: text("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
    token: text("token").notNull().unique(),
    expiresAt: integer("expires_at", { mode: "timestamp_ms" }).notNull(),
    ipAddress: text("ip_address"),
    userAgent: text("user_agent"),
    createdAt: integer("created_at", { mode: "timestamp_ms" }).notNull(),
    updatedAt: integer("updated_at", { mode: "timestamp_ms" }).notNull(),
  },
  (table) => [index("sessions_user_id").on(table.userId)],
)

export const accounts = sqliteTable(
  "accounts",
  {
    id: text("id").primaryKey(),
    userId: text("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
    providerId: text("provider_id").notNull(), // "discord" | "google"
    accountId: text("account_id").notNull(), // the user's id at the provider
    accessToken: text("access_token"),
    refreshToken: text("refresh_token"),
    idToken: text("id_token"),
    accessTokenExpiresAt: integer("access_token_expires_at", { mode: "timestamp_ms" }),
    refreshTokenExpiresAt: integer("refresh_token_expires_at", { mode: "timestamp_ms" }),
    scope: text("scope"),
    password: text("password"),
    createdAt: integer("created_at", { mode: "timestamp_ms" }).notNull(),
    updatedAt: integer("updated_at", { mode: "timestamp_ms" }).notNull(),
  },
  (table) => [index("accounts_user_id").on(table.userId)],
)

export const verifications = sqliteTable("verifications", {
  id: text("id").primaryKey(),
  identifier: text("identifier").notNull(),
  value: text("value").notNull(),
  expiresAt: integer("expires_at", { mode: "timestamp_ms" }).notNull(),
  createdAt: integer("created_at", { mode: "timestamp_ms" }).notNull(),
  updatedAt: integer("updated_at", { mode: "timestamp_ms" }).notNull(),
})

// Squads (ADR-007). A Squad is a list of PUUIDs: player, Match and MMR data stays global.
export const squads = sqliteTable("squads", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  name: text("name").notNull(),
  slug: text("slug").notNull().unique(),
  ownerUserId: text("owner_user_id").references(() => users.id), // null until the Operator claims the migrated Squad
  inviteToken: text("invite_token").unique(),
  createdAt: integer("created_at").notNull(),
})

export const squadMembers = sqliteTable(
  "squad_members",
  {
    squadId: integer("squad_id").notNull().references(() => squads.id, { onDelete: "cascade" }),
    userId: text("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
    role: text("role", { enum: ["owner", "member"] }).notNull(),
    linkedPuuid: text("linked_puuid"), // the Linked Player: which Tracked Player this User is
    joinedAt: integer("joined_at").notNull(),
  },
  (table) => [
    primaryKey({ columns: [table.squadId, table.userId] }),
    index("squad_members_user_idx").on(table.userId),
    uniqueIndex("squad_members_linked_player_idx").on(table.squadId, table.linkedPuuid), // one person per player; nulls don't collide
  ],
)

export const squadPlayers = sqliteTable(
  "squad_players",
  {
    squadId: integer("squad_id").notNull().references(() => squads.id, { onDelete: "cascade" }),
    puuid: text("puuid").notNull(), // no FK: a purged player's row may outlive the players row
    status: text("status", { enum: ["active", "removed"] }).notNull().default("active"),
    removedAt: integer("removed_at"),
    addedAt: integer("added_at").notNull(),
  },
  (table) => [primaryKey({ columns: [table.squadId, table.puuid] }), index("squad_players_puuid_idx").on(table.puuid)],
)

// Unused personal Invite Links (#240): one per Tracked Player of a Squad. A used or revoked link is deleted, so it looks like an unknown one.
// Linking anyone to that player, or removing the player from the Squad, deletes it in the same transaction, so it can't revive on an unlink or an Undo.
export const playerInvites = sqliteTable(
  "player_invites",
  {
    squadId: integer("squad_id").notNull().references(() => squads.id, { onDelete: "cascade" }),
    puuid: text("puuid").notNull(),
    token: text("token").notNull().unique(), // stored as is, like squads.invite_token: the Owner copies it again later
    createdAt: integer("created_at").notNull(),
  },
  (table) => [primaryKey({ columns: [table.squadId, table.puuid] })],
)

// One API Key per Squad (ADR-007), AES-256-GCM encrypted under the deployment key secret. Only the worker decrypts; the web app reads last4 and status.
export const squadApiKeys = sqliteTable("squad_api_keys", {
  squadId: integer("squad_id").primaryKey().references(() => squads.id, { onDelete: "cascade" }),
  ciphertext: text("ciphertext").notNull(), // base64
  iv: text("iv").notNull(), // base64
  authTag: text("auth_tag").notNull(), // base64
  last4: text("last4").notNull(),
  status: text("status", { enum: ["checking", "valid", "invalid"] }).notNull().default("checking"),
  lastError: text("last_error"),
  checkedAt: integer("checked_at"),
})
