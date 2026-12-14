# Task breakdown

Each module of `docs/implementation/implementation-plan.md` split into tasks small enough to build and verify one at a time. Order within a module is top-down; a task marked ⛔ waits on the decision in brackets (see `docs/implementation/reviews/readiness-report.md`). Every task ends with `tsc`, `eslint` and `vitest` green and is left uncommitted for review.

## M0 · Base cleanup
- [ ] T0.1 Delete `src/app/_prototype/`, `src/components/prototype-switcher.tsx`; reset `/`, `/p/[riotId]`, `/m/[matchId]`, `/squad` to placeholder pages
- [ ] T0.2 Add dependencies: drizzle-orm, drizzle-kit, better-sqlite3, zod, tsx, vitest, @playwright/test, recharts
- [ ] T0.3 npm scripts: `dev`, `start` (web + worker), `worker`, `test`, `test:e2e`, `db:migrate`
- [ ] T0.4 Anonymise other players' Riot IDs in `tests/fixtures/henrikdev/` (keep PUUID consistency)
- [ ] T0.5 Rename `package.json` / `package-lock.json` name `valorant-tracker` → `fragdex` [C-1]

## M1 · DB schema
- [ ] T1.1 Verify `better-sqlite3` installs and opens a file on Node 24 / Windows (R-4) — stop and report if not
- [ ] T1.2 Drizzle schema for every table in `docs/api/data-models.md` (incl. Δ columns once approved)
- [ ] T1.3 Connection helper: WAL, `busy_timeout` 5000, foreign keys on
- [ ] T1.4 Migrations + `db:migrate`; test: migrate an in-memory DB

## M2 · HenrikDev client
- [ ] T2.1 Zod schemas for account v1, matches v4 (used fields), MMR v2; test against the three fixtures
- [ ] T2.2 Fetch wrapper: `Authorization` from `HENRIKDEV_API_KEY`, region/platform paths
- [ ] T2.3 Throttle from `x-ratelimit-remaining/reset`; 429 wait-and-retry; test with mocked fetch (never > 30 per 60 s)
- [ ] T2.4 Typed errors: missing key, not found, shape changed, upstream down

## M3 · normalize
- [ ] T3.1 gzip store/load helpers for `raw_matches`
- [ ] T3.2 `matches` + `match_teams` rows; `rounds_played` excludes padded `Surrendered` rounds — test with the 1–6 surrender fixture (7 rounds)
- [ ] T3.3 `match_players` rows (all 10 players)
- [ ] T3.4 `rounds` (1-based) and `round_economy`
- [ ] T3.5 `kills` incl. assistants, weapon fields, `distance_cm`
- [ ] T3.6 Idempotent re-normalize of one Match / all Matches
- [ ] T3.7 Skip derivation for non-2-Team Matches [C-6]
- [ ] T3.8 `is_remake` [A-4] · ⛔ `is_custom` [M-6]

## M4 · Content cache
- [ ] T4.1 Fetch agents, maps, competitive tiers, weapons, seasons into `content`
- [ ] T4.2 Act label helper (season id → "V26 · ACT VI"); test with fixture season id
- [ ] T4.3 Refresh when a new `game_version` appears

## M5 · Stats queries
- [ ] T5.1 Filter helper (queue id, season id | all; excludes Excluded Matches)
- [ ] T5.2 Core stats: ACS, ADR, HS%, K/D, KDA — tests against hand-computed fixture values
- [ ] T5.3 Win% = W ÷ (W+L), draws left out [A-1]
- [ ] T5.4 First Bloods / First Deaths, multi-kills, Clutches won (ceremony)
- [ ] T5.5 Clutches played (kill timeline)
- [ ] T5.6 KAST, 3 s trade window [A-2]
- [ ] T5.7 Agent, map (attack/defense), weapon stats (`type == "Weapon"`, longest kill); no K/D with weapon [M-8, reversed by v1.1 #138: K/D column added]
- [ ] T5.8 Played Together, Stacks (Party), Head-to-Head
- [ ] T5.9 Squad Standing (≥ 10 Matches), Awards, Squad MVP — ⛔ tie rule [F09]
- [ ] T5.10 Records; RR-based ones only over Matches with RR data, labelled "since tracking began" [C-7]
- [ ] T5.11 Act progress series (RR where known, tier steps otherwise)
- [ ] T5.12 Buy types 1,500 / 3,900, Pistol = Rounds 1 & 13 [A-3]
- [ ] T5.13 Performance Score: store `performance_score`, average over Matches that have it, "—" otherwise

## M6 · Worker
- [ ] T6.1 Config parse + validation [M-1]
- [ ] T6.2 Reconcile: new player, rename/alias, missing player → removed; debounced `fs.watch`
- [ ] T6.3 Job loop on `sync_jobs` (claim, run, done/failed, progress)
- [ ] T6.4 Sync: page 0 per player, stop on known Matches, MMR append
- [ ] T6.5 Backfill with resumable `backfill_cursor`
- [ ] T6.6 30-min schedule + start-up Sync
- [ ] T6.7 Purge after 24 h, transactional, keeps shared Matches

## M7 · App shell
- [ ] T7.1 Layout, header, footer, nav (Home · Squad) [C-5], product name Fragdex + tagline [C-1]
- [ ] T7.2 Mode/Act selects bound to URL; defaults; fallback for bad params ⛔ Mode list [M-9]
- [ ] T7.3 Sync chip, popover, "Sync now" (`requestSync()`), failure banner
- [ ] T7.4 Live-refresh poller (10 s, `router.refresh()`)
- [ ] T7.5 Shared atoms: RankEmblem, AgentIcon, ResultPips, RrSparkline, RrProgress, SectionHeading, MatchRow, StatCard, TabNav
- [ ] ~~T7.6 Search~~ dropped for v1 [M-4]
- [ ] T7.7 Shared empty/loading/error pattern [M-5]

## M8 · Home
- [ ] T8.1 Player cards (Admin double-width), "Today" in server local zone [M-2]
- [ ] T8.2 Recent Matches list
- [ ] T8.3 Highlights (3 Awards) [A-5]

## M9 · Profile
- [ ] T9.1 Route `/p/[riotId]/[tab]`, alias redirect, 404
- [ ] T9.2 Hero + Act progress chart (Recharts), past Act → "Peak · {Act}" rank [M-7]
- [ ] T9.3 Overview tab
- [ ] T9.4 Matches tab (by day, server local zone) [M-2]
- [ ] T9.5 Agents, Maps tabs
- [ ] T9.6 Weapons tab
- [ ] T9.7 Teammates tab + Stacks [A-6]
- [ ] T9.8 "Compare" button → `/compare?players=…` [M-3]

## M10 · Match
- [ ] T10.1 Route, 404, header
- [ ] T10.2 Scoreboard tab: squad cards, two tables, API MVP badges
- [ ] T10.3 Rounds tab: strip, `?round=`, buys, kill feed ⛔ timer-expiry icon [M-6]
- [ ] T10.4 Economy tab [A-3]

## M11 · Squad
- [ ] T11.1 Squad MVP hero
- [ ] T11.2 Records shelf
- [ ] T11.3 Awards table

## M11b · Compare (F11)
- [ ] T11b.1 `getCompare(puuids, filter)` reusing profile, teammate, agent and map queries; test: columns equal Profile values
- [ ] T11b.2 Route `/compare`, `players` param parsing (drop unknown/duplicates, max 5), chip row with add/remove
- [ ] T11b.3 Stat duel table with best-value highlight
- [ ] T11b.4 Together & Head-to-Head pair list, expandable latest Matches
- [ ] T11b.5 Agents & Maps columns

## M12 · End to end
- [ ] T12.1 Seed script: fixture DB from anonymised fixtures
- [ ] T12.2 Playwright: each page (incl. `/compare`) renders; filters change numbers; tabs and `?round=` work; old Riot ID redirects
