# Data models

SQLite (WAL) via Drizzle + better-sqlite3 `[SPEC §6]`. `raw_matches` is the source of truth; all `match*`, `rounds`, `round_economy`, `kills` rows are derived by `normalize()` and can be dropped and rebuilt without API calls `[ADR-4]`. Baseline: `[SPEC §7]`. Rows marked **Δ** are changes proposed by this audit, with the reason.

## 1. Tables

### Players
| Table | Column | Type | Constraint / note |
| --- | --- | --- | --- |
| `players` | `puuid` | text | PK |
| | `riot_id` | text | current `name#tag` |
| | `region` | text | from config `players[].region` (M-1, decided 2026-11-27) |
| | `is_admin` | int (bool) | exactly one active admin |
| | `status` | text | `active` \| `removed` |
| | `removed_at` | int (ms) | null unless removed |
| | `backfill_cursor` | int | next `start` offset; null when done |
| | `backfill_done_at` | int (ms) | **Δ** marks Backfill complete (distinguishes "done" from "never started") |
| | `card_id` | text | in-game player card id (#247); null = none known, the main agent shows |
| | `card_checked_at` | int (ms) | last card lookup, successful or not; Sync looks again after 24 h |
| `player_aliases` | `riot_id` | text | PK (lower-cased) |
| | `puuid` | text | FK → players |
| | `last_seen_at` | int (ms) | |

### Matches (derived)
| Table | Column | Type | Source path `[FX]` |
| --- | --- | --- | --- |
| `raw_matches` | `match_id` | text PK | `metadata.match_id` |
| | `api_version` | text | `"v4"` |
| | `fetched_at` | int | now |
| | `json_gzip` | blob | gzip of the Match object `[ADR-4 amended]` |
| `matches` | `match_id` | text PK | `metadata.match_id` |
| | `queue_id` | text | `metadata.queue.id` |
| | `mode_type` | text | **Δ** `metadata.queue.mode_type` (stored for every Match; C-6) |
| | `season_id` | text | `metadata.season.id` |
| | `map_id` | text | `metadata.map.id` |
| | `game_version` | text | **Δ** `metadata.game_version` (content refresh trigger) |
| | `started_at` | int | `metadata.started_at` |
| | `length_ms` | int | `metadata.game_length_in_ms` |
| | `rounds_played` | int | count of `rounds[]` with `result != "Surrendered"` `[DN]` |
| | `ended_by_surrender` | int | **Δ** any round `result == "Surrendered"` |
| | `is_remake` | int | surrender ∧ `rounds_played` ≤ 3 ∧ no RR change (A-4) |
| | `is_custom` | int | rule M-6 (`queue_id` = `custom`) |
| | `mvp_puuid` | text | **Δ** `metadata.mvp.puuid` (C-4) |
| `match_teams` **Δ** | (`match_id`,`team_id`) | PK | `teams[]` — needed for result, score, Team MVP, draws |
| | `rounds_won`, `rounds_lost` | int | `teams[].rounds` |
| | `won` | int | `teams[].won` |
| | `mvp_puuid` | text | `teams[].mvp.puuid` |
| `match_players` | (`match_id`,`puuid`) | PK | `players[]` — all 10 players |
| | `riot_id` | text | **Δ** `name#tag` at match time (scoreboard shows strangers) |
| | `team_id`, `party_id`, `agent_id` | text | |
| | `tier_id` | int | `players[].tier.id` |
| | `score`, `kills`, `deaths`, `assists`, `headshots`, `bodyshots`, `legshots` | int | `players[].stats.*` |
| | `damage_dealt`, `damage_received` | int | `players[].stats.damage.*` |
| | `afk_rounds` | int | **Δ** `players[].behavior.afk_rounds` (kept for re-checking A-4) |
| | `performance_score` | real | **Δ** `players[].performance.score`; null before 13.06 |
| | `kast_rounds`, `clutches_played`, `clutches_won`, `first_bloods`, `first_deaths`, `three_kills`, `four_kills`, `five_kills`, `attack_rounds_won`, `attack_rounds_played`, `defense_rounds_won`, `defense_rounds_played` | int | **Δ** per-Match round facts of this player, computed by normalize from `kills` and `rounds` at ingest (`fillMatchPlayerFacts`), so stats only SUM them (NFR-4). `three_kills`..`five_kills` = Rounds with exactly 3, 4 or 5+ Kills on opponents; `attack_*`/`defense_*` = Rounds of this player's Team by side, from `rounds.winning_team_role`. Partial index `match_players_uncomputed_facts_idx` (nulls only) makes "any Match left to fill?" a constant-time probe; `kills_killer_match_idx` serves the Weapons tab. All null together = not computed yet (Match stored before the columns existed): stats then derive them from `kills`/`rounds` at query time, and the worker fills them at start. Rebuildable: `rebuildAll` recomputes them |
| `rounds` | (`match_id`,`round_no`) | PK | `round_no` = array index + 1, padded rounds **not stored** |
| | `result`, `winning_team`, `ceremony`, `ceremony_puuid` | text | |
| | `first_blood_puuid` | text | **Δ** `rounds[].first_blood.puuid` |
| | `winning_team_role` | text | **Δ** `rounds[].winning_team_role` (`Attacker`/`Defender`/`None`); exact attack/defense split, null until re-normalized |
| | `plant_site`, `planter_puuid`, `plant_ms` | | `rounds[].plant` |
| | `defuser_puuid`, `defuse_ms` | | `rounds[].defuse` |
| `round_economy` | (`match_id`,`round_no`,`puuid`) | PK | `rounds[].stats[].economy` |
| | `loadout_value`, `remaining` | int | |
| | `weapon_id`, `armor_id` | text | nullable |
| `kills` | `id` | int PK autoincrement | |
| | `match_id`, `round_no` | | `kills[].round + 1` |
| | `time_ms` | int | `time_in_round_in_ms` |
| | `killer_puuid`, `victim_puuid` | text | |
| | `weapon_id`, `weapon_name`, `weapon_type` | text | null weapon → all null |
| | `distance_cm` | int | killer pos (`player_locations`) ↔ victim `location`; null if killer pos missing |
| | `assistant_puuids` | text (JSON array) | |

### Rank, content, jobs
| Table | Columns | Note |
| --- | --- | --- |
| `mmr_history` | PK (`puuid`,`match_id`); `rr`, `rr_change`, `rr_before`, `elo`, `tier_id`, `tier_before_id`, `season_id`, `date`, `is_placement` | Appended every Sync; source of exact RR `[DN]` |
| `content` | PK (`kind`,`id`); `name`, `icon_url`, `image_url`, `extra` (JSON: role, gradient, colour, category, parent, start/end), `game_version` | `kind` ∈ agent, map, tier, weapon, season |
| `sync_jobs` | see `docs/api/api-contracts.md` §3.2 | `[ADR-3]` (name: C-2) |

## 2. Indexes (proposed)
`matches(queue_id, season_id, started_at)`, `match_players(puuid, match_id)`, `match_players(match_id, party_id)`, `kills(match_id, round_no, time_ms)`, `kills(killer_puuid, match_id)`, `kills(victim_puuid, match_id)`, `mmr_history(puuid, date)`, `sync_jobs(status, created_at)`.

## 3. Transformation rules (normalize)
1. Decompress → validate with Zod (fields above only) → derive rows in one transaction; re-running is idempotent (delete derived rows for the match, insert again).
2. Skip derivation (keep raw only) when `teams.length != 2`: only 2-Team Matches get derived rows and stats; other Modes stay raw and can be re-derived later `[ADR-4]` (C-6, decided 2026-11-27).
3. Padded `Surrendered` rounds are not stored in `rounds`; kills/economy referring to them do not exist `[DN]`.
4. Weapon kills = `weapon.type == "Weapon"`; ability and environment kills kept with their `weapon_*` for the kill feed.
5. Strangers' rows are kept (scoreboard); only Tracked Players appear in stats.

## 4. Retention
- Removal purge deletes: `players` row, `player_aliases`, `mmr_history`, and Matches (raw + derived) in which no other active or removed-within-24 h Tracked Player appears `[SPEC §8]`.
- Raw blobs of shared Matches still contain the removed player as a participant (accepted, discovery decision).
