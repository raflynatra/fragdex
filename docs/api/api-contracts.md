# API contracts

**CONFIRMED** = observed in real responses `[FX]` (2026-11-27) or documented in `[DN]`. **PROPOSED** = designed here, not yet built or observed; needs approval. Only fields the app uses are listed; the raw JSON is stored whole `[ADR-4]`, so unlisted fields are never lost.

## 1. External: HenrikDev API `[ADR-1]`

Base URL `https://api.henrikdev.xyz`. Auth: header `Authorization: <HENRIKDEV_API_KEY>` from `.env.local` — **CONFIRMED** `[SCRIPT]`.

### 1.1 Rate limit — CONFIRMED
- Policy header `ratelimit-policy: "per1min";q=30;w=60` → 30 requests per 60 s per key.
- Headers on every response: `x-ratelimit-limit`, `x-ratelimit-remaining`, `x-ratelimit-reset` (seconds).
- Cost: 1 per call + 1 per background Riot request; matches list with `size=10` cost 11 `[DN]`.

### 1.2 `GET /valorant/v1/account/{name}/{tag}` — CONFIRMED
Use: resolve Riot ID → PUUID and region (config reconciliation).

| Field | Type | Use |
| --- | --- | --- |
| `data.puuid` | string (UUID) | Player identity `[G]` |
| `data.region` | string, e.g. `ap` | Region for later calls (config `region` per player, M-1 decided 2026-11-27) |
| `data.name`, `data.tag` | string | Current Riot ID |
| `data.card.id` | string (GUID), optional | The in-game player card, stored on `players.card_id` (#247). The picture is `https://media.valorant-api.com/playercards/<id>/smallart.png`. Read when a player is added and once a day during Sync |
| `data.account_level`, `data.last_update` | — | Unused |

### 1.3 `GET /valorant/v4/by-puuid/matches/{region}/pc/{puuid}?size={1..10}&start={offset}` — CONFIRMED
Use: Sync (page 0) and Backfill (paging). Returns full Match objects `{status, data: Match[]}`; same shape as v4 match details `[DN]`. Optional filters `mode`/`queue`/`map` exist but are not used (all Modes are saved `[SPEC §2]`).

Match fields used:

| Path | Type | Notes |
| --- | --- | --- |
| `metadata.match_id` | UUID | Primary key |
| `metadata.queue.{id,name,mode_type}` | strings | Seen: `competitive`/`unrated`/`abilitydraftarena`; `mode_type` `Standard` or other |
| `metadata.season.{id,short}` | UUID, e.g. `e11a6` | `season.id` = valorant-api season UUID (verified: → "V26 · ACT VI") |
| `metadata.map.{id,name}` | | |
| `metadata.started_at` | ISO date-time | |
| `metadata.game_length_in_ms` | int | |
| `metadata.is_completed` | bool | |
| `metadata.mvp` | `{puuid,name,tag,team}` | Match MVP (replaces "highest score", C-4) |
| `metadata.region`, `metadata.platform` | | `ap`, `pc` |
| `teams[]` | `{team_id, rounds:{won,lost}, won, mvp, placement}` | `team_id` `Red`/`Blue` in 5v5; `Team_1..8` in Gauntlet |
| `players[].{puuid,name,tag,team_id,party_id}` | | `party_id` → Party `[G]` |
| `players[].agent.{id,name}` | | |
| `players[].tier.{id,name}` | int, string | Tier at match time |
| `players[].stats.{score,kills,deaths,assists,headshots,bodyshots,legshots}` | ints | |
| `players[].stats.damage.{dealt,received}` | ints | |
| `players[].behavior.afk_rounds` | int | Kept for re-checking the Remake rule (A-4) |
| `rounds[]` | array | **Padded with `result:"Surrendered"` rounds on surrender** `[DN]` |
| `rounds[].{result, winning_team, winning_team_role}` | | result seen: `Elimination`, `Defuse`, `Detonate`, `Surrendered` |
| `rounds[].{ceremony, ceremony_player, ceremony_team}` | | `CeremonyClutch`, `CeremonyFlawless`, `CeremonyTeamAce`, `CeremonyThrifty`, `CeremonyCloser`, `CeremonyDefault`, `""` |
| `rounds[].first_blood` | player ref \| null | |
| `rounds[].plant` | `{round_time_in_ms, site, location{x,y}, player}` \| null | |
| `rounds[].defuse` | `{round_time_in_ms, location, player}` \| null | |
| `rounds[].stats[].{player, stats:{score,kills,headshots,bodyshots,legshots}}` | | Per-round per-player |
| `rounds[].stats[].economy.{loadout_value, remaining, weapon, armor}` | | Per-round per-player |
| `rounds[].stats[].damage_events[]` | `{player, damage, headshots, bodyshots, legshots}` | `player` = receiver (verified sum) |
| `kills[].{round, time_in_round_in_ms, killer, victim, assistants[]}` | | `round` is **0-based** |
| `kills[].weapon` | `{id,name,type}` \| null | null = environment; abilities have names like Showstopper |
| `kills[].location`, `kills[].player_locations[]` | cm | victim position; killer position by puuid |

**Not available:** headshot flag per kill; per-round credits spent; remake/custom flags `[DN]`.

### 1.4 `GET /valorant/v2/by-puuid/mmr-history/{region}/pc/{puuid}` — CONFIRMED
Returns `{status, data:{account:{name,tag,puuid}, history:[…]}}`, **only the newest 20 Competitive entries** `[DN]`.

| Field | Type | Use |
| --- | --- | --- |
| `match_id` | UUID | Join to Match |
| `rr`, `last_change`, `rr_before_update` | ints | RR after, change, before |
| `elo` | int | Unused for display |
| `tier.{id,name}`, `tier_before_update` | | |
| `season.{id,short}`, `date`, `map`, `queue_id` | | |
| `is_placement_match`, `afk_penalty`, `rr_penalty`, `refunded_rr` | | Shown as-is; no business rule defined |

### 1.5 Error scenarios
| Scenario | Status | Behaviour |
| --- | --- | --- |
| Rate limit hit | 429 — **PROPOSED** reading of `Retry-After`/`x-ratelimit-reset` (headers CONFIRMED present on 200s) | Wait until reset, retry same request |
| Missing/invalid key | 401/403 — **PROPOSED** (not observed) | Fail job, banner "API key missing or invalid" |
| Riot ID not found | 404 — **PROPOSED** (not observed) | Reconcile logs warning; player kept if already known |
| HenrikDev / Riot down | 5xx — **PROPOSED** | Fail job, retry next interval; pages show last saved data |
| Response shape changed | Zod error | Raw JSON still saved; job fails with field path; banner |
Error body shape is **unverified** (docs page `valorant/error-codes.md` not read).

## 2. External: valorant-api.com (static content, no key)

| Endpoint | Fields used | Status |
| --- | --- | --- |
| `/v1/agents?isPlayableCharacter=true` | `uuid, displayName, role.displayName, displayIcon, bustPortrait, fullPortrait, backgroundGradientColors` | CONFIRMED (used in `[PROTO]`) |
| `/v1/maps` | `uuid, displayName, splash, listViewIcon, listViewIconTall` | CONFIRMED |
| `/v1/competitivetiers` (last set) | `tiers[].{tier, tierName, largeIcon, color}` | CONFIRMED |
| `/v1/weapons` | `uuid, displayName, killStreamIcon, displayIcon, category` | CONFIRMED |
| `/v1/seasons` | `uuid, displayName, type, startTime, endTime, parentUuid` | CONFIRMED (Act = `type EAresSeasonType::Act`; Episode via `parentUuid`) |
Images load from `https://media.valorant-api.com/**` (allowed in `next.config.ts`). Refresh trigger: **PROPOSED** — when a stored Match has a `metadata.game_version` not seen before.

## 3. Internal contracts — all PROPOSED

### 3.1 `tracked-players.json` — APPROVED (M-1, decided 2026-11-27)
```json
{
  "admin": "alice#1234",
  "players": [
    { "riotId": "alice#1234", "region": "ap" },
    { "riotId": "ana#4040", "region": "ap" }
  ]
}
```
Validation: valid JSON; `riotId` contains exactly one `#`; `region` ∈ `ap, eu, na, kr, latam, br`; `admin` is one of the listed `riotId`s; no duplicates (case-insensitive). Invalid file → keep previous list, log error, show banner; never purge on a parse error.

### 3.2 `sync_jobs` row
`{ id, kind: "sync" | "backfill" | "purge", puuid | null, status: "pending" | "running" | "done" | "failed", progress: { page, matchesSaved } | null, error: string | null, created_at, finished_at }`. Transitions: pending → running → done | failed; failed → (new pending row at next interval).

### 3.3 Server action `requestSync()`
Inserts one `sync` row unless a `pending`/`running` sync exists (idempotent). Returns `{ queued: boolean }`. No auth (LAN-only, `[ADR-2]`).

### 3.4 Routes and search params
| Route | Params | Search params |
| --- | --- | --- |
| `/` | — | `mode`, `act` |
| `/p/[riotId]` | `riotId` = `name-tag` (last `-` splits tag) | `mode`, `act`, tab via segment `/p/[riotId]/[tab]` (agreed: tabs are their own URLs `[SPEC §4]`) |
| `/m/[matchId]` | UUID | `tab`, `round` |
| `/squad` | — | `mode`, `act` |
| `/compare` | — | `players` (comma-separated `name-tag`, 2–5), `mode`, `act` (F11) |
`mode` default `competitive`; `act` default = newest Act with ≥ 1 non-Excluded Match `[SPEC §4]`; `act=all` = All-time.

### 3.5 Stats query layer (server-only functions)
`getProfileSummary(puuid, filter)`, `getAgentStats`, `getMapStats`, `getWeaponStats`, `getTeammateStats`, `getMatchHistory(puuid, filter, cursor)`, `getMatchDetail(matchId)`, `getDirectory(filter)`, `getAwards(filter)`, `getRecords()`, `getCompare(puuids, filter)`, `getSyncStatus()`, where `filter = { queueId, seasonId | "all" }`. Each returns plain serialisable objects; formulas per `docs/implementation/feature-specifications/` F4.
