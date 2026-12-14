# Artifact inventory

Audit date: 2026-11-27. Scope: everything produced during discovery and prototyping. Nothing below was recreated; this file only records what exists, its status, and where artifacts disagree.

## Source tags used across docs/

| Tag | Artifact | Location |
| --- | --- | --- |
| `[G]` | Domain glossary | `docs/discovery/glossary.md` |
| `[ADR-1]`…`[ADR-4]` | Architecture Decision Records | `docs/architecture/adr/001…004-*.md` |
| `[DN]` | API findings (verified HenrikDev facts) | `docs/api/api-findings.md` |
| `[FX]` | Recorded real API responses | `tests/fixtures/henrikdev/{account-v1,matches-v4,mmr-history-v2}.json` |
| `[SPEC §n]` | Product & technical spec (PRD/FSD/TSD) | Claude Doc: https://claude.ai/artifact/LY9miTouS2SpLhrRuxe3Jc; repo copy `docs/product-technical-spec.md` |
| `[ARCH]` | Architecture page (diagrams, schema, pages) | Artifact: https://claude.ai/artifact/8fpzW7CN85fWht7NsEs6gU |
| `[PROTO:<page>-<variant>]` | Chosen UI prototype | branch `prototype/ui-variants` (commit `6df95be`), files under `src/app/_prototype/` |
| `[SCRIPT]` | Fixture recorder | `scripts/record-henrikdev-fixtures.mjs` |
| `[AGENTS]` | Next.js 16 agent rules | `AGENTS.md` |

## Inventory

| # | Artifact | Status | Notes |
| --- | --- | --- | --- |
| 1 | `[G]` Glossary | **Current** | 26 terms (Performance Score added). Title renamed to Fragdex (C-1). |
| 2 | `[ADR-1]` HenrikDev as data source | **Current** | Confirmed by `[FX]`. |
| 3 | `[ADR-2]` Self-hosted, SQLite, LAN-only | **Current** | |
| 4 | `[ADR-3]` Worker owns sync via jobs table | **Current, minor naming drift** | Says `sync_job`; `[SPEC §7]` says `sync_jobs` (C-2). |
| 5 | `[ADR-4]` Raw JSON is source of truth | **Updated in this audit** | Storage claim ("roughly double, negligible") contradicted by `[DN]` (~370 KB/match). Consequence rewritten: gzip storage. See `docs/implementation/reviews/architecture-validation.md`. |
| 6 | `[DN]` HenrikDev data notes | **Current** | Verified 2026-11-27. |
| 7 | `[FX]` Real API fixtures | **Current, not committable as-is** | Contain other players' Riot IDs; anonymise before commit. |
| 8 | `[SPEC]` Product & technical spec | **Current** (updated 2026-11-27, rev 127) | Brought in line with the 16 decisions; Awards/Records copied into F09. Repo copy: `docs/product-technical-spec.md`. Draws comment answered. |
| 9 | `[ARCH]` Architecture page | **Partly stale** | "Stats and friend views" table predates the Party decision (C-3); schema table lacks `round_economy`, `match_teams`. `[SPEC]` and this folder supersede it. |
| 10 | `[PROTO]` UI prototypes | **Current (reference only)** | Chosen: Home `home-directory-D`, Profile `profile-D`, Match `match-D`, Squad `squad-bragging-C`. Fake data; numbers are not specs. |
| 11 | `[SCRIPT]` Fixture recorder | **Current** | 3 read-only calls. |
| 12 | `[AGENTS]` | **Current** | Next.js 16 has breaking changes; read bundled docs first. |
| 13 | `README.md` | **Stale (scaffold default)** | create-next-app boilerplate; no project content. |
| 14 | Next.js / shadcn scaffold | **Current** | Next 16.4.6, React 19.3, Tailwind 4.3, shadcn base-nova (Base UI). `cacheComponents: true`. |

### Added in the docs reorganisation (2026-11-27)
Composed from the artifacts above; no new decisions. Files moved, not rewritten: glossary (repo root → `docs/discovery/`), ADRs (`docs/adr/000n` → `docs/architecture/adr/00n`), API findings, contracts, data models, plan, reviews.

| # | Artifact | Status | Built from |
| --- | --- | --- | --- |
| 15 | `docs/discovery/requirements.md` | **New** | `[SPEC §1–2]`, feature specs, ADRs |
| 16 | `docs/discovery/user-flows.md` | **New** | Feature specs F1–F9, `[PROTO]` |
| 17 | `docs/architecture/system-architecture.md` | **New** | `[SPEC §6]`, `[ARCH]`, ADRs, architecture validation |
| 18 | `docs/design/design-system.md` | **New** | `globals.css`, `layout.tsx`, `src/components/ui/`, `[PROTO]` atoms |
| 19 | `docs/design/ui-specifications.md` | **New** | `[SPEC §4]`, chosen `[PROTO]` variants |
| 20 | `docs/design/prototype/*.png` | **New** | 11 screenshots of chosen variants |
| 21 | `docs/implementation/feature-specifications/F01–F10` | **Split** | One file per feature (was one file) |
| 22 | `docs/implementation/task-breakdown.md` | **New** | Implementation plan modules |

## Conflicts found (not silently resolved)

| ID | Conflict | Where | Proposed resolution (needs approval) |
| --- | --- | --- | --- |
| C-1 | Product name: "Valorant Tracker" vs "Squad Tracker" | `[G]` title, `package.json` name vs `[PROTO]`, `[SPEC]` | **RESOLVED 2026-11-27:** name **Fragdex**, tagline "Valorant squad stats" (header + tab title + footer notice). `package.json` → `fragdex` (T0.5). Repo folder rename left to the user. |
| C-2 | Jobs table name `sync_job` vs `sync_jobs` | `[ADR-3]` vs `[SPEC §7]` | Use `sync_jobs` (plural like other tables); ADR text is illustrative. |
| C-3 | Played Together / Stack = same Team | `[ARCH]` stats table | Superseded by `[G]` (same Party, decided 2026-11-27). `[ARCH]` is stale. |
| C-4 | MVP badges computed as "highest score" | `[PROTO:match-D]`, `[SPEC §4]` | API provides `metadata.mvp` and `teams[].mvp` `[FX]`; use those. |
| C-5 | Nav shows "Matches" and "Agents" pages | `[PROTO]` header, `[SPEC §4]` | **RESOLVED 2026-11-27:** removed from nav for v1 (nav = Home · Squad). |
| C-6 | "All Modes are saved" vs 2-Team data model | `[SPEC §2]` vs `[FX]` (`abilitydraftarena` has 8 teams) | **RESOLVED 2026-11-27:** store raw for every Mode; derive only 2-Team Matches (`teams.length == 2`). |
| C-7 | Record "Best day (net RR)" for all-time | `[SPEC §9]` vs `[DN]` (RR only known from tracking start) | **RESOLVED 2026-11-27:** computed only over Matches with RR data, labelled "since tracking began". |

## Unconfirmed assumptions (authored during spec writing, not decided by the product owner)

| ID | Assumption | Where | Effect if wrong |
| --- | --- | --- | --- |
| A-1 | **RESOLVED 2026-11-27:** draws left out: Win% = W ÷ (W + L) | `[SPEC §9]` (open comment) | — |
| A-2 | **RESOLVED 2026-11-27:** KAST trade window = 3 s (Riot publishes none; matches current trackers) | `[SPEC §9]` | — |
| A-3 | **RESOLVED 2026-11-27:** Buy-type thresholds: Eco < 1,500, Half 1,500–3,899, Full ≥ 3,900 (per-player loadout), approved | `[SPEC §9]` | — |
| A-4 | **RESOLVED 2026-11-27:** Remake = `Surrendered` with ≤ 3 real Rounds and no RR change, approved; re-check on the first real Remake | `[SPEC §9]`, `[DN]` | Wrong Matches excluded/included |
| A-5 | **RESOLVED 2026-11-27:** kept as specified: Home Highlights = Top Fragger, Climber, Winner | `[SPEC §4]` (proposed default, no objection given) | Cosmetic |
| A-6 | **RESOLVED 2026-11-27:** kept as specified: Stacks live on the Profile Teammates tab | `[SPEC §4]` (proposed default, no objection given) | Placement only |
| A-7 | **RESOLVED 2026-11-27:** kept as specified: Sync interval 30 min, job poll 2 s, live refresh 10 s | `[SPEC §6, §8]` | Freshness vs API budget |
| A-8 | **RESOLVED 2026-11-27:** kept as specified: Awards (9 categories) and Squad MVP points (3/2/1) | `[PROTO:squad-bragging-C]` accepted as a whole | Award list |

## Missing requirements / specifications

| ID | Missing | Needed by |
| --- | --- | --- |
| M-1 | **RESOLVED 2026-11-27:** format in `api-contracts.md` §3.1 approved, `region` per player | Config, Sync |
| M-2 | **RESOLVED 2026-11-27:** server (Admin PC) local time zone; `TZ` env overrides | Home, Profile Matches tab, Records |
| M-3 | **RESOLVED 2026-11-27:** buttons merged into one "Compare" → new Compare page F11 (S-2) | Profile |
| M-4 | **RESOLVED 2026-11-27:** no header search in v1 | App shell |
| M-5 | **RESOLVED 2026-11-27:** one shared empty / loading / error pattern, plain tone (`ui-specifications.md`) | All pages |
| M-6 | Custom-game queue id; timer-expiry round result value | Stats exclusions, Rounds tab |
| M-7 | **RESOLVED 2026-11-27:** peak tier in that Act, labelled "Peak · {Act}" | Profile, Home |
| M-8 | **RESOLVED 2026-11-27:** "K/D with weapon" column dropped; **reversed by v1.1 (#138):** column added | Weapons tab |
| M-9 | Mode select options (which queue ids are listed, labels) | App shell |
| M-10 | How far back the v4 match list pages | Backfill expectations |

## Scope added during the decision session

| ID | Addition | Decided |
| --- | --- | --- |
| S-1 | Show Riot's Performance Score (`players[].performance.score`, 0–500, game ≥ 13.06) on the Match Scoreboard and as a Profile stat card; "—" for older Matches. New column `match_players.performance_score`, task T5.13. | 2026-11-27 |
| S-2 | Compare page `/compare?players=…` (F11): 2–5 Tracked Players, stat duel with best-value highlight, Together \& Head-to-Head pair list, Agents \& Maps. Replaces the Profile Compare + Head-to-Head buttons. Tasks M11b. | 2026-11-27 |
