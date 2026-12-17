# Fragdex — Product & Technical Spec

> Copy of the shared spec doc https://claude.ai/artifact/LY9miTouS2SpLhrRuxe3Jc, exported 2026-11-27 (doc rev 127). The doc is the editable original; the rest of `docs/` is the source of truth where they differ.

## 1. Overview

Fragdex ("Valorant squad stats") is a private Valorant stats tracker for one friend group: tracker.gg, but only for you and your friends. It collects every Match of a fixed list of Tracked Players, keeps them forever, and shows rich individual profiles plus a hall of fame for the group.

**Why it exists.** Public trackers treat a player as one of millions and lose history after a while. Fragdex keeps a permanent archive for a handful of friends and adds what public trackers lack: who queues with whom, group Awards and Records.

**Goals for v1**

- Every Tracked Player has a tracker.gg-quality profile: rank and RR history, core stats, agents, maps, weapons, teammates.
- Every Match has a full breakdown: scoreboard, round timeline with kill feed, economy.
- The group has bragging rights: a Squad MVP, Awards per stat category, and Records.
- Data keeps accumulating while the app runs, so history grows beyond what the API itself keeps.

**Success criteria**

- A new friend added to the config has their available history fetched within ~20 minutes (about 25 Matches per minute on the free API key).
- Stats on a profile match the in-game scoreboard for the same Match (ACS, Performance Score, K/D/A, ADR, HS%).
- Opening any page on the local network renders in under 1 second with ~10 players and ~10,000 Matches stored.

## 2. Users and scope

One Admin runs the app on their own PC; everyone else views it on the home network.

| User | What they do | Access |
| --- | --- | --- |
| Admin | Edits the Tracked Player list (config file), starts the app, is featured first on Home | Their PC |
| Tracked Player (friend) | Views own and others' profiles, matches, squad page | Same LAN, no login |

**In scope for v1**

- Pages: Home (player directory), Profile, Match, Squad (hall of fame), Compare.
- All Modes are saved (stats are derived only for 2-Team Matches; other Modes stay raw); stats are always shown per Mode and per Act, defaulting to Competitive and the newest Act with data.
- Automatic Sync while the app runs, Backfill of a new player's history, manual refresh.

**Non-goals for v1**

- No public lookup of arbitrary Riot IDs; only Tracked Players who agreed to be tracked.
- No live-match overlay, no desktop app, no game-client integration.
- No internet hosting, accounts or login; LAN only.
- No global percentiles ("top 8%"): comparisons are against the squad only.
- No Riot official API: it requires a production key and Riot Sign-On that a private app will not get.

## 3. Glossary

Code, UI copy and docs use exactly these words; the "Avoid" column lists synonyms that must not appear. The source of truth is `docs/discovery/glossary``.md` in the repo.

| Term | Meaning | Avoid |
| --- | --- | --- |
| Tracked Player | A friend on the Admin's list whose Matches are collected and kept | User, account, member |
| Admin | The one person who edits the Tracked Player list; also a Tracked Player, featured first on Home | Owner, moderator |
| Riot ID | Display name `name#tag`; can change, used for lookup only | Username, gamertag |
| PUUID | Riot's permanent player id; the identity of a Tracked Player | Player ID, account ID |
| Removal | Taking a player off the list: hidden at once, data purged after 24 h unless re-added | Untrack, delete |
| Match | One completed game with its players, Teams and Rounds | Game, session |
| Mode | The queue a Match was played in; stats never mix Modes | Queue type |
| Act | Riot's competitive season unit; ranks reset each Act | Season, split |
| Round | One round of a Match, with its plant/defuse and economy | Turn |
| Team | One of the two sides in a Match | Side, squad |
| Party | Players who queued into a Match together | Group, premade, lobby |
| Squad | All active Tracked Players as one group | Team, friends list |
| Played Together | Two Tracked Players in the same Party in a Match | Duo game |
| Stack | The exact set of 2+ Tracked Players in one Party in a Match | Group, premade |
| Head-to-Head | Two Tracked Players on opposing Teams in a Match | Versus match |
| First Blood / First Death | The first kill / first death of a Round | Opening kill, entry |
| KAST | Share of Rounds with a Kill, Assist, Survival or being Traded (a teammate kills the killer within 3 s) | Round contribution |
| Performance Score | Riot's own 0–500 per-Match rating, on the in-game scoreboard since patch 13.06; taken from the API, missing for older Matches | Rating |
| Clutch | A Round won by the last player alive on their Team (1vX) | Retake |
| Squad Standing | A player's position among ranked Tracked Players for one stat | Percentile, rank |
| Award | Title held by the ranked player leading one stat category for a Mode and Act | Badge, achievement |
| Record | Best single-Match or single-day performance in the squad, with its Match | High score |
| Remake | A Match voided by vote in its first Rounds, no RR change | Forfeit |
| Excluded Match | A saved Match counted in no stats: a Remake or a custom game | Invalid match |
| Sync | Pulling a Tracked Player's newest Matches | Refresh, poll |
| Backfill | One-time deep fetch of a new player's older Matches | Import |

## 4. Functional spec

Five pages; the Profile is the core page and everything else leads to it or adds to it. Visual reference for every page: branch `prototype/ui-variants` (variant D of each page, Squad variant C).

**Global behaviour (every page)**

- Header: logo "FRAGDEX" with the tagline "Valorant squad stats" (also the browser tab title), nav (Home · Squad), Mode select, Act select, sync chip, the Admin's avatar.
- Mode and Act live in the URL (`?mode=&act=`) and carry across pages. Defaults: Competitive, and the newest Act that has at least one non-Excluded Match.
- Sync chip: "synced 2m ago" or "syncing ana… backfill 340/~900"; click opens a popover of recent sync jobs and a "Sync now" button. A banner appears only when a job failed (e.g. "HenrikDev response changed, sync paused").
- Live refresh: a client component checks the latest job time every 10 s and calls `router.refresh()` when it changes; scroll and tabs are kept.
- Look: dark-first, data-dense, tabular numbers; game art (agent portraits, rank emblems, map art) from valorant-api.com; footer carries Riot's "not endorsed by Riot Games" notice.
- Desktop-first; usable on a phone (tables scroll sideways).
- "Today" and day grouping use the Admin PC's local time zone.
- Empty, loading and error states share one pattern: a short message saying what is missing and what will fill it (e.g. "No Competitive Matches in V26 · ACT VI yet"), skeletons while loading.

**Home — `/` (player directory)**

- One card per Tracked Player: main agent portrait, Riot ID, rank emblem, rank name, RR bar, today's W-L and RR change (or "last played …"), last-10 result pips. The Admin is pinned first on a double-width card with ACS, K/D, Win%.
- Players under 10 Matches in the selected Mode and Act show "n/10 to rank".
- Below the cards: Recent Matches (map art, score, who played, agents) and Highlights (3 Awards, linking to `/squad`).

**Profile — `/p/[riotId]`** (URL uses `name-tag`; old Riot IDs redirect to the current one)

- Hero: agent icon, Riot ID, rank emblem, RR bar, peak rank (with a past Act selected, the rank shown is the peak in that Act, labelled "Peak · {Act}"), last-10 pips, a Compare button (opens the Compare page), Act progress chart (exact RR line; dashed tier steps where RR is unknown).
- Tabs, each its own URL:
  - Overview: sidebar (top maps, plays with) + stat cards with per-Match sparkline and Squad Standing (ACS, Performance Score, K/D, ADR, HS%, Win%, KAST) + round impact (First Bloods, Clutches, multi-kills) + top-3 agent portrait cards + 5 latest Matches.
  - Matches: history grouped by day (days in the Admin PC's time zone), each day with W-L, average ACS and net RR.
  - Agents: table with role, share played, Win%, K/D, ACS, ADR, HS%.
  - Maps: map-art tiles with Win%, Matches, ACS, attack and defense win rate.
  - Weapons: weapon art, kills and share, longest kill. No HS% per weapon (data not available).
  - Teammates: Played Together win rate and count, Head-to-Head record, and the Stacks this player was in.

**Match — `/m/[matchId]`**

- Header: map art, result, score, Mode, date, length, each Team's average rank.
- Tabs: Scoreboard (default) · Rounds · Economy.
  - Scoreboard opens with "Your squad in this match": a card per Tracked Player in the Match (agent portrait, position in the lobby, ACS, K/D/A, ADR, HS%, First Bloods, rounds with a kill) and the Admin's RR change. Then both Teams' full scoreboards (all 10 players) including Performance Score ("—" before patch 13.06) with Match MVP / Team MVP badges; Tracked Players are highlighted and link to their profiles.
  - Rounds: a strip of every Round showing how it ended and the side swap; `?round=N` shows that Round's buys for both Teams and the kill feed (weapon art, assists).
  - Economy: win rate per buy type (Pistol, Eco, Half buy, Full buy) and a per-Round loadout chart for both Teams.

**Squad — `/squad` (hall of fame)**

- Hero: Squad MVP of the Act (3 points per Award held, 2 for second, 1 for third), the Awards they hold, #2 and #3.
- Records: best single-Match or single-day performances, each linking to its Match.
- Awards table: holder, value, and who is chasing, for 9 categories (section 9). Only ranked players (10+ Matches) compete.

**Compare — `/compare?players=…`** (added 2026-11-27)

- 2–5 Tracked Players picked as chips (× removes, + adds); opened from the Profile's Compare button; the player list lives in the URL.
- Stat duel: one column per player (rank, Matches, Win%, ACS, Performance Score, K/D, ADR, HS%, KAST, First Bloods, First Deaths, Clutches won); the best value in each row is highlighted.
- Together & Head-to-Head: one row per pair with Matches in the same Party and win rate, plus their record on opposing Teams.
- Agents & Maps: each player's top 3 agents and win% per map, side by side.

## 5. Data source: HenrikDev API

All Match and rank data comes from the unofficial HenrikDev API, which wraps the game client's internal endpoints. Facts below were verified on 2026-11-27 against real responses saved in `tests/fixtures/henrikdev/`; details are in `docs/``api/api-finding``s.md`.

**Endpoints used**

| Purpose | Endpoint | Notes |
| --- | --- | --- |
| Riot ID → PUUID | `GET /valorant/v1/account/{name}/{tag}` | Cost 1 |
| Matches (Sync, Backfill) | `GET /valorant/v4/by-puuid/matches/{region}/pc/{puuid}?size=10&start=N` | Full match objects incl. rounds, kills, economy; cost 1 + 1 per Match (11 for 10) |
| RR history | `GET /valorant/v2/by-puuid/mmr-history/{region}/pc/{puuid}` | Last 20 Competitive entries only |
| Agents, maps, ranks, weapons art | valorant-api.com `/v1/agents`, `/v1/maps`, `/v1/competitivetiers`, `/v1/weapons` | Free, cached per patch |

**Limits and terms**

- Free key: 30 requests per minute, per key. Respect `x-ratelimit-remaining` / `x-ratelimit-reset`; back off on 429.
- Key lives in `.env.local` as `HENRIKDEV_API_KEY` (git-ignored); sent as the `Authorization` header. *Superseded by ADR-007: each Squad stores its own encrypted key in Settings; `HENRIKDEV_API_KEY` is read once by the migration.*
- HenrikDev terms: players must consent, no large analytics projects. A private friends-only tracker fits.

**Verified quirks the code must handle**

1. **Surrendered matches are padded with fake Rounds** whose `result` is `Surrendered`. Rounds played = Rounds whose result is not `Surrendered`; ACS, ADR and KAST divide by that.
2. **MMR history returns only the last 20 Competitive entries.** Every Sync must save new entries before they drop off. Backfilled older Matches have the tier at match time (`players[].tier`) but no RR change.
3. **No headshot flag on kills.** HS% comes from per-player shot counts; there is no HS% per weapon.
4. `rounds[].result` values seen: `Elimination`, `Defuse`, `Detonate`, `Surrendered` (timer expiry assumed `""`).
5. `rounds[].ceremony` marks Riot's own `CeremonyClutch`, `CeremonyFlawless`, `CeremonyTeamAce`, `CeremonyThrifty`.
6. `damage_events[].player` is the **receiver**; events sum to the dealer's `stats.damage.dealt` (all events incl. friendly and ordinary self damage, minus the 999 suicide event).
7. Kill positions are in centimetres (killer from `player_locations[]`, victim from `location`).
8. `kills[].weapon` can be null (environment) or an ability (Showstopper, Blade Storm); the Weapons tab keeps `weapon.type === "Weapon"` only.
9. `kills[].round` is 0-based.
10. Raw JSON is ~370 KB per Match; store it gzip-compressed.
11. Queue ids seen: `competitive`, `unrated`, `abilitydraftarena` (Gauntlet, 8 teams, not 5v5).

## 6. Architecture

Two processes on the Admin's PC share one SQLite file: a Next.js web app that only reads it, and a worker that alone calls the internet and writes match data.

*[Diagram: system architecture · 2 processes, 1 database, 2 external APIs. View it in the doc.]*

The web app asks for work only by inserting a `sync_jobs` row; the worker polls that table every 2 s and writes progress back to it. `npm start` launches both.

| Layer | Choice |
| --- | --- |
| Runtime | Node 24, TypeScript, npm |
| Web | Next.js 16 App Router (Server Components read the DB directly; one server action for refresh), React 19 |
| UI | Tailwind CSS 4, shadcn/ui (Base UI), Recharts for charts, lucide icons; fonts Barlow Condensed, Inter, JetBrains Mono |
| Data access | Drizzle ORM + better-sqlite3, SQLite in WAL mode |
| Validation | Zod at the HenrikDev boundary (only the fields we map) |
| Worker | `worker.ts` run with `tsx`; `node:zlib` for gzip, `fs.watch` for the config |
| Tests | Vitest, Playwright |
| Hosting | The Admin's PC; reachable on the home LAN; no auth because nothing is internet-facing |

## 7. Data model

One SQLite file (WAL mode), accessed with Drizzle ORM over better-sqlite3. `raw_matches` is the source of truth; every other match table is derived from it by a pure `normalize()` step and can be rebuilt at any time without calling the API (ADR 004).

| Table | Key columns | Notes |
| --- | --- | --- |
| `players` | `puuid` PK, `riot_id`, `region`, `is_admin`, `status` (active / removed), `removed_at`, `backfill_cursor` | Tracked Players only |
| `player_aliases` | `riot_id` PK, `puuid`, `last_seen_at` | Every Riot ID a player has used; old profile URLs redirect |
| `raw_matches` | `match_id` PK, `api_version`, `fetched_at`, `json_gzip` (blob) | Never edited after insert |
| `matches` | `match_id` PK, `queue_id`, `mode`, `season_id`, `map_id`, `started_at`, `length_ms`, `rounds_played`, `is_remake`, `is_custom`, `winning_team` | Derived; indexed on (`queue_id`, `season_id`) |
| `match_players` | (`match_id`, `puuid`) PK, `team_id`, `party_id`, `agent_id`, `tier_id`, `score`, `kills`, `deaths`, `assists`, `headshots`, `bodyshots`, `legshots`, `damage_dealt`, `damage_received` | All 10 players, strangers included (scoreboard needs them) |
| `rounds` | (`match_id`, `round_no`) PK, `result`, `winning_team`, `ceremony`, `ceremony_puuid`, `plant_site`, `planter_puuid`, `plant_ms`, `defuser_puuid`, `defuse_ms` | `round_no` 1-based in our tables |
| `round_economy` | (`match_id`, `round_no`, `puuid`) PK, `loadout_value`, `remaining`, `weapon_id`, `armor_id` | Buy type from each player's own loadout value |
| `kills` | `match_id`, `round_no`, `time_ms`, `killer_puuid`, `victim_puuid`, `weapon_id`, `weapon_type`, `distance_cm`, `assistant_puuids` (JSON) | Feeds kill feed, First Bloods, KAST, Clutch attempts, Weapons tab |
| `mmr_history` | (`puuid`, `match_id`) PK, `rr`, `rr_change`, `elo`, `tier_id`, `season_id`, `date` | Appended every Sync; never deleted except on Removal purge |
| `content` | (`kind`, `id`) PK, `name`, `icon_url`, `image_url`, `patch` | Agents, maps, ranks, weapons, Acts |
| `sync_jobs` | `id` PK, `kind` (sync / backfill / purge), `puuid`, `status` (pending / running / done / failed), `progress`, `error`, `created_at`, `finished_at` | The only link between web app and worker (ADR 003) |

Stats are SQL aggregates filtered by Mode and Act. Per-Match, per-player round facts (KAST rounds, Clutches, multi-kills, First Bloods and Deaths) are precomputed at ingest as columns of `match_players` and only summed at query time (NFR-4, ADR 004 amendment); there are no rollup tables across Matches. Expected scale: ~10 players, a few thousand Matches each.

Columns added after this table was written (`match_teams`, `mode_type`, `game_version`, `mvp_puuid`, `ended_by_surrender`, `performance_score`, `afk_rounds`, `riot_id` at match time, `backfill_done_at`) are listed in `docs/api/data-models.md`, which is authoritative.

## 8. Sync, Backfill and Removal

Only the worker process calls HenrikDev, so it alone owns the rate budget and de-duplication. Jobs run one at a time from the `sync_jobs` queue.

**Config reconciliation** (on worker start and on every save of `tracked-players.json`, via `fs.watch`) *(Retired by #166 / ADR-007: no config file is imported or watched; Squads manage Tracked Players in Settings.)*

1. Read the list of Riot IDs, each player's region and which one is the Admin (format in docs/api/api-contracts.md §3.1).
2. Unknown Riot ID → resolve to PUUID. Same PUUID as an existing player = a rename: update `riot_id`, add an alias. New PUUID = insert player, queue a `backfill` job.
3. A player missing from the config → Removal (below). A Riot ID that no longer resolves → log a warning, keep the player.

**Sync** (on worker start, every 30 minutes, and on "Sync now")

1. For each active player: fetch page 0 of the match list (10 Matches) and their MMR history.
2. Insert Matches not yet in `raw_matches` (a Match shared by several friends is stored once), run `normalize()`, append new `mmr_history` rows.
3. Stop paging once a page contains only known Matches.

**Backfill** (once per new player)

- Page through the match list (`start` += 10) until a page returns no Matches, saving `backfill_cursor` after each page so a restart resumes.
- Budget: about 25 Matches per minute on the free key; 500 Matches ≈ 20 minutes.

**Rate limiting and failures**

- Before each call, check the remaining budget from the last response headers; on 429 wait for `Retry-After` / reset.
- Zod validates the fields we map. A shape change fails the job with a clear `error` and shows the banner; the raw JSON is still saved.
- Failed jobs are retried at the next interval.

**Removal lifecycle**

| State | Entered when | Effect |
| --- | --- | --- |
| active | Riot ID in config | Synced and shown |
| removed | Riot ID deleted from config | Hidden, no Sync; re-adding within 24 h restores everything |
| purged | 24 h after removal | Player row, aliases, MMR history and Matches nobody else tracked played in are deleted. Matches shared with other Tracked Players are kept. |

## 9. Stats, Awards and Records

Every stat is computed within one Mode and one Act (or All-time), leaving out Excluded Matches. "Rounds played" never counts padded `Surrendered` Rounds.

**Stat definitions**

| Stat | Formula |
| --- | --- |
| ACS | score ÷ rounds played |
| ADR | damage dealt ÷ rounds played |
| HS% | headshots ÷ (headshots + bodyshots + legshots) |
| K/D · KDA | kills ÷ deaths · (kills + assists) ÷ deaths |
| Win% | Matches won ÷ (Matches won + Matches lost); draws are left out |
| KAST | Rounds with a kill, an assist, survival, or being traded ÷ rounds played. Traded = the player's killer is killed by a teammate within 3 s |
| Performance Score | Riot's players[].performance.score (0–500) from the API, averaged over Matches that have it; "—" for Matches before patch 13.06 |
| First Bloods / First Deaths | Player is killer / victim of the Round's earliest kill |
| Clutches won | Rounds whose ceremony is `CeremonyClutch` and `ceremony_player` is the player |
| Clutches played | Rounds where the player was the last alive on their Team facing 1+ opponents (from the kill timeline) |
| Multi-kills | Rounds with 3, 4 or 5 kills by the player (5 = Ace) |
| Buy type | Each player's own loadout value: Pistol (Rounds 1 and 13), Eco (< 1,500), Half buy (1,500–3,899), Full buy (≥ 3,900) |
| Squad Standing | Position among ranked players (10+ Matches in the Mode and Act) for one stat |
| Played Together | Matches where both players share a `party_id`; win rate together = wins ÷ those Matches |

**Excluded Matches**

- Remake: ended by `Surrendered` with 3 or fewer real Rounds and no RR change (heuristic, unverified on real data).
- Custom game: `metadata.queue.id` is `custom` (mode_type `Skirmish`); flagged `is_custom` in normalize.
- Saved but counted nowhere.

**Awards** (holder = ranked player leading the category for the selected Mode and Act)

| Award | Category |
| --- | --- |
| Top Fragger | ACS |
| Sharpshooter | HS% |
| Damage Dealer | ADR |
| Opener | First Bloods per Match |
| Clutch Master | Clutches won |
| Team Player | KAST |
| Winner | Win% |
| Climber | RR gained this Act (tracked RR only) |
| Grinder | Matches played |

**Squad MVP**: 3 points per Award held, 2 per second place, 1 per third; most points wins.

**Records** (all-time, with the Match they happened in): most kills in a Match, highest ACS in a Match, best day (net RR, since tracking began), longest win streak, most First Bloods in a Match, biggest Clutch (1vX).

## 10. Testing and quality

Tests never call the live API; they run on recorded HenrikDev responses in `tests/fixtures/henrikdev/` (committed; every player, including the tracked one, is anonymised by `scripts/anonymise-fixtures.mjs`; a missing fixture fails the suite).

| Layer | Tool | Covers |
| --- | --- | --- |
| Unit / integration | Vitest + in-memory SQLite | `normalize()` on real fixtures; every stat in section 9; padded `Surrendered` Rounds; Remake and Excluded Match rules; Party / Stack / Head-to-Head membership; Award and Squad MVP ranking; Removal purge keeps shared Matches |
| HenrikDev client | Vitest | Zod parsing of fixtures; a changed shape fails with a readable error; 429 back-off |
| End to end | Playwright against a fixture-seeded SQLite file | Each page renders; Mode/Act filters change numbers; tabs and `?round=` work; old Riot ID redirects |

**Definition of done for any change**

- `npx tsc --noEmit`, `npx eslint src` and `npx vitest run` pass.
- New stat logic ships with at least one test that would fail if the formula broke.
- UI changes are checked in the browser against the matching prototype variant.
- Code follows the repo rules: descriptive variable names (no `e`, `it`, `k`), terms from the glossary, commit messages as one conventional-commit line with no trailers, finished work left uncommitted for review.

## 11. Decisions and open questions

Four architecture decisions are recorded as ADRs in `docs/a``rchitecture/a``dr/`; do not reverse them without writing a new ADR.

| ADR | Decision | Why |
| --- | --- | --- |
| 001 | HenrikDev API is the data source | Riot's official match API needs a production key and Riot Sign-On a private app will not get |
| 002 | Self-hosted on the Admin's PC, SQLite, LAN only, no login | No hosting cost; Vercel cannot keep a SQLite file; nothing is internet-facing |
| 003 | A separate worker owns all syncing; the web app reaches it only through `sync_jobs` | One process owns the rate limit and de-duplication; no duplicate timers from dev hot reload |
| 004 | Raw match JSON is the source of truth; tables are derived | Old Matches cannot be refetched; a new stat or an API shape change is fixed by re-running `normalize()` |

**Other product decisions**: Played Together and Stacks require the same Party; the Act chart shows dashed tier steps where RR is unknown; the Weapons tab has no HS% per weapon; `/squad` is about bragging rights, pair statistics live on the Profile's Teammates tab. Decisions of 2026-11-27 (name Fragdex, nav, draws, KAST 3 s, Compare page, Performance Score and others) are recorded in docs/implementation/reviews/readiness-report.md.

**Open questions**

- [x] How a custom game appears (`queue.id` value) — `custom`.
- [ ] How a Remake appears — confirm the heuristic (≤ 3 real Rounds, `Surrendered`, no RR change) on a real one.
- [ ] How far back the v4 match list pages — observe during the first Backfill.
- [ ] Value of `rounds[].result` when the timer expires (assumed `""`).
- [ ] Which Modes the Mode select lists, and their labels.
- [ ] Who holds an Award when two players tie.

## 12. Build plan and handoff

The design is finished and prototyped; nothing of the real app is built yet. Build in this order, each step test-first and left as uncommitted changes for review.

1. **Clean the base.** On `main`, delete `src/app/_prototype/`, `src/components/prototype-switcher.tsx` and the prototype routes; keep the Next.js 16 scaffold, shadcn/ui setup, palette (`globals.css`), fonts and `next.config.ts` image config.
2. **Schema.** Drizzle schema for the section 7 tables, migrations, WAL mode.
3. **normalize().** Pure function: raw match JSON → rows for `matches`, `match_players`, `rounds`, `round_economy`, `kills`. Tests on the real fixtures, including the padded-surrender match.
4. **Stats queries.** One function per stat in section 9, filtered by Mode and Act, with tests.
5. **HenrikDev client.** Fetch + Zod + rate-limit handling, tested on fixtures.
6. **Worker.** Config reconciliation, Sync, Backfill, MMR append, Removal purge, `sync_jobs`; `npm start` runs `next start` and the worker together.
7. **Content cache.** valorant-api.com agents, maps, ranks, weapons, Acts into `content`.
8. **Pages.** Rebuild Home, Profile, Match, Squad and the new Compare page as server components reading the database, matching the prototype variants; charts with Recharts.
9. **End-to-end tests** on a fixture-seeded database.

**Where things are**

| What | Where |
| --- | --- |
| Repo | `D:\Personal\Apps\valorant-tracker` (git, `main` has no commits yet) |
| UI reference | branch `prototype/ui-variants`, commit `6df95be`; run it and open `/`, `/p/ana-4040`, `/m/a1`, `/squad` |
| Glossary | `docs/discovery/glossary``.md` |
| ADRs | `docs/a``rchitecture/adr/``001` – `00``4` |
| API findings | `docs/``api/api-finding``s.md` |
| Real API fixtures | `tests/fixtures/henrikdev/` (+ `scripts/record-henrikdev-fixtures.mjs` to re-record) |
| API key | `.env.local` → `HENRIKDEV_API_KEY` (never commit, never print). Superseded by ADR-007: per-Squad keys in `squad_api_keys`, encrypted under `KEY_ENCRYPTION_SECRET` |
| This spec in the repo | docs/product-technical-spec.md (Markdown export of this doc) |

**Rules for whoever builds it**

- This Next.js version has breaking changes: read `node_modules/next/dist/docs/` before writing framework code (see `AGENTS.md`). Pages reading `searchParams` need `export const instant = false`.
- Use glossary terms in code and UI; descriptive variable names; no new dependencies where Node's standard library does the job.
- Never commit `docs/` unless asked; commits are one conventional-commit line with no trailers.
- The dev machine runs low on memory: background dev servers may be stopped; check port 3123 for an orphaned `node` process before restarting.
