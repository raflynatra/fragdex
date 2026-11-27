# Implementation plan

Thirteen modules, each independently testable. Each ships test-first and is left as uncommitted changes for review (repo rule). Features: `docs/implementation/feature-specifications/`; contracts: `docs/api/api-contracts.md`; tables: `docs/api/data-models.md`.

## Dependency order

```mermaid
flowchart LR
  M0[M0 Base cleanup] --> M1[M1 DB schema]
  M0 --> M2[M2 HenrikDev client]
  M1 --> M3[M3 normalize]
  M2 --> M3
  M1 --> M4[M4 Content cache]
  M3 --> M5[M5 Stats queries]
  M1 --> M6[M6 Worker]
  M2 --> M6
  M3 --> M6
  M4 --> M7[M7 App shell]
  M5 --> M7
  M6 --> M7
  M7 --> M8[M8 Home]
  M7 --> M9[M9 Profile]
  M7 --> M10[M10 Match]
  M7 --> M11[M11 Squad]
  M8 --> M12[M12 E2E]
  M9 --> M12
  M10 --> M12
  M11 --> M12
```
Parallel lanes: M1 ∥ M2 · M4 ∥ M3 · M8–M11 in parallel after M7.

## Modules

| Module | Scope | Depends on | Backend responsibilities | Frontend responsibilities | Acceptance criteria | Tests |
| --- | --- | --- | --- | --- | --- | --- |
| **M0 Base cleanup** | Remove `src/app/_prototype/`, `prototype-switcher`, prototype routes; keep scaffold, shadcn, palette, fonts, image config; add deps decided in discovery: drizzle-orm, drizzle-kit, better-sqlite3, zod, tsx, vitest, @playwright/test, recharts | — | npm scripts `dev`, `start` (web + worker), `test`, `test:e2e` | Empty placeholder pages for the 4 routes | `tsc`, `eslint` pass; `npm run dev` serves 4 placeholders | none new |
| **M1 DB schema** | Drizzle schema for all tables in `docs/api/data-models.md`, migrations, WAL, `busy_timeout` | M0 | `src/db/*` | — | Migrate creates every table/index; `better-sqlite3` installs on Node 24 (R-4) | Vitest: migrate in-memory DB |
| **M2 HenrikDev client** | Typed fetchers for account v1, matches v4, MMR v2; Zod schemas for used fields; header-driven throttle; 429 retry | M0 | `src/henrik/*` | — | Parses all 3 fixtures; never sends > 30 req per 60 s in a simulated run | Vitest with fixtures + mocked fetch |
| **M3 normalize** | Raw Match → derived rows (rules `data-models.md` §3); gzip in/out; idempotent re-run | M1, M2 | `src/normalize/*` | — | Fixture surrender Match → 7 rounds; damage sums match `stats.damage.dealt`; re-run yields identical rows | Vitest on all 10 fixture Matches |
| **M4 Content cache** | Fetch valorant-api agents/maps/tiers/weapons/seasons into `content` | M1 | `src/content/*` | Image URL helpers | Fixture season id → "V26 · ACT VI" | Vitest with recorded content JSON |
| **M5 Stats queries** | Functions in `api-contracts.md` §3.5, formulas F4 | M3 | `src/stats/*` | — | Hand-computed values for fixtures match; Mode/Act filter respected; Excluded Matches ignored | Vitest per stat |
| **M6 Worker** | Config reconcile (F1), Sync/Backfill (F2), MMR append, Removal/purge (F3), job loop on `sync_jobs` | M1, M2, M3 | `worker.ts`, `src/worker/*`, `src/config/*` | — | F1–F3 acceptance criteria | Vitest with mocked client + temp DB; debounce test for `fs.watch` |
| **M7 App shell** | Header, Mode/Act selects bound to URL, sync chip + popover, banner, live-refresh poller, footer, `requestSync()` | M4, M5, M6 | `getSyncStatus`, server action | Layout, shared atoms: `RankEmblem`, `AgentIcon`, `ResultPips`, `RrSparkline`, `SectionHeading`, `MatchRow` (designs in `[PROTO]`) | F5 acceptance criteria | Vitest for param parsing; Playwright later |
| **M8 Home** | F6 | M7 | `getDirectory`, recent Matches, `getAwards` (top 3) | Player cards, feed, Highlights | F6 acceptance | Playwright (M12) |
| **M9 Profile** | F7, tab segments, alias redirect | M7 | Profile queries | Hero, Act chart (Recharts, dashed/solid), 6 tabs | F7 acceptance | Playwright (M12) |
| **M10 Match** | F8 | M7 | `getMatchDetail` | Squad cards, scoreboards, round strip, kill feed, economy chart | F8 acceptance | Playwright (M12) |
| **M11 Squad** | F9 | M7 | `getAwards`, `getRecords` | MVP hero, Records shelf, Awards table | F9 acceptance | Playwright (M12) |
| **M12 E2E** | Fixture-seeded DB; page flows | M8–M11 | Seed script | — | All pages render; filters change numbers; tabs and `?round=` work; old Riot ID redirects | Playwright |

## Shared components (built once in M7, reused by M8–M11)
`RankEmblem`, `AgentIcon`, `ResultPips`, `RrSparkline`, `SectionHeading`, `MatchRow`, `StatCard`, `TabNav` — visual reference in `src/app/_prototype/home-chrome.tsx` and `profile-variants.tsx` on branch `prototype/ui-variants`. Rewrite, do not copy prototype code `[PROTO]` (prototype rule: no tests, fake data).

## Definition of done (every module)
`npx tsc --noEmit`, `npx eslint src`, `npx vitest run` pass · new stat logic ships with at least one test that would fail if the formula broke `[SPEC §10]` · glossary terms in code and UI · descriptive variable names · no committed `docs/` · uncommitted changes left for review `[SPEC §10]`.
