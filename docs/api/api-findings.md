# API findings (HenrikDev)

Verified against real responses recorded on 2026-11-27 (`tests/fixtures/henrikdev/`: account v1, matches v4 ×10, MMR history v2) plus the v4.6.0 docs.

## Costs
- Free key: **30 requests/min** (`ratelimit-policy: per1min;q=30`).
- `GET /valorant/v4/by-puuid/matches/{region}/pc/{puuid}?size=10` cost **11** (1 + 1 per match fetched from Riot). Returns full match objects (players, rounds, kills, economy) — no per-match detail call needed.
- ~**370 KB raw JSON per match**. Store blobs gzip-compressed (`node:zlib`).

## Match shape (v4)
- `metadata.queue.id`: seen `competitive`, `unrated`, `abilitydraftarena` (Gauntlet, 8 teams — not a 5v5 mode). Custom games: `custom` (name "Custom Game", mode_type `Skirmish`).
- `rounds[].result`: seen `Elimination`, `Defuse`, `Detonate`, `Surrendered`. No time-expired value seen yet (Riot uses `""`).
- **Surrendered matches pad `rounds[]` with fake `Surrendered` rounds** (a 1–6 surrender had 14 rounds). Rounds played = rounds whose result ≠ `Surrendered`. Use that for ACS/ADR/KAST denominators.
- `rounds[].ceremony` / `ceremony_player`: `CeremonyClutch`, `CeremonyFlawless`, `CeremonyTeamAce`, `CeremonyCloser`, `CeremonyThrifty`, `CeremonyDefault`, `""`. Riot's own clutch flag — usable for Clutches won.
- `rounds[].first_blood`, `plant {site, player, round_time_in_ms, location}`, `defuse` present.
- `rounds[].stats[].damage_events[]`: `player` is the **receiver**; events sum to the dealer's `players[].stats.damage.dealt`: all events over real Rounds, including friendly and ordinary self damage, minus the one self event of 999 (suicide/environment, `weapon` null). Verified on all 80 player-Match rows in the fixtures.
- `rounds[].stats[].economy`: `loadout_value`, `remaining`, `weapon`, `armor`.
- `kills[]`: `round` (0-based), `time_in_round_in_ms`, `killer`, `victim`, `assistants[]`, `location` (= victim position), `player_locations[]` (killer position by puuid), `weapon {id, name, type}` or **null** (environment/spike), `secondary_fire_mode`. **No headshot flag.**
- Kill distance: map units are **centimetres** (median 17.5 m, max 63 m) → longest kill works.
- Weapons tab: only `weapon.type === "Weapon"`; ability kills (Showstopper, Blade Storm…) are separate.
- `players[].party_id` present → Party detection works. `players[].tier` = tier at match time.

## MMR history (v2)
- Returns only the **last 20 Competitive entries** (here: 6 days). Newest first. Fields: `match_id`, `rr`, `last_change`, `elo`, `tier`, `tier_before_update`, `rr_before_update`, `date`, `season.short`, `is_placement_match`, `afk_penalty`…
- Consequence: exact RR history only exists from when the tracker starts syncing a player (plus the 20 entries available then). Backfilled older Matches have tier (from `players[].tier`) but no RR.
- Every Sync must also fetch MMR history and store new entries before they fall out of the 20-entry window.
- **Decided:** the Act progress chart draws a dashed tier-step line for Matches without RR, then the solid exact-RR line once RR data exists.

## Still unverified
- How a remake looks (assumed: `Surrendered` within the first rounds, `last_change` 0).
- How far back the v4 match list pages.
