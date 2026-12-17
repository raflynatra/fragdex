# System architecture

> **Partly superseded (ADR-006, ADR-007):** Fragdex now runs on a VPS with sign-in, and `tracked-players.json` is no longer read (#166). Each Squad manages its Tracked Players and its own encrypted API Key in Settings. The diagram and the `config` row below describe v1.

Two processes on the Admin's PC share one SQLite file: a Next.js web app that only reads it (plus one job insert), and a worker that alone calls the internet and writes Match data. Decisions: `docs/architecture/adr/` (001–004). Risks and validation: `docs/implementation/reviews/architecture-validation.md`.

## Components
```mermaid
flowchart LR
  Browser["Browser (PC or home LAN)"] -- HTTP --> Web["Next.js web app<br/>Server Components read SQLite<br/>requestSync() inserts sync_jobs"]
  Web -- reads / inserts job --> DB[("SQLite (WAL)<br/>raw_matches (gzip JSON)<br/>derived match tables<br/>mmr_history · content · sync_jobs")]
  Worker["worker.ts<br/>Sync · Backfill · reconcile<br/>MMR append · Removal purge"] -- writes --> DB
  DB -- polls sync_jobs every 2 s --> Worker
  Config["tracked-players.json"] -- fs.watch --> Worker
  Worker -- "≤ 30 req/min" --> Henrik["HenrikDev API<br/>matches · MMR · account"]
  Worker -- per game version --> VApi["valorant-api.com<br/>agents · maps · ranks · weapons · seasons"]
  Browser -. images .-> Media["media.valorant-api.com"]
```
Only the worker imports the HenrikDev client `[ADR-3]`. The web app and the worker never talk directly; `sync_jobs` is the only link.

## Technology
| Layer | Choice | Source |
| --- | --- | --- |
| Runtime | Node 24, TypeScript, npm | installed |
| Web | Next.js 16.4 App Router, React 19.3, `cacheComponents: true` | `package.json`, `next.config.ts` |
| UI | Tailwind CSS 4, shadcn/ui (Base UI, style `base-nova`), lucide icons, Recharts (to add) | `components.json`, `[SPEC §6]` |
| Data | SQLite WAL, Drizzle ORM + better-sqlite3 (to add) | `[ADR-2]`, `[SPEC §6]` |
| Validation | Zod at the HenrikDev boundary | `[SPEC §6]` |
| Worker | `worker.ts` via `tsx`; `node:zlib`, `fs.watch` | `[ADR-3]`, `[ADR-4]` |
| Tests | Vitest, Playwright | `[SPEC §10]` |

## Module boundaries
| Module | Path | Responsibility | May import |
| --- | --- | --- | --- |
| config | `src/config/` | Parse and validate `tracked-players.json` | — |
| henrik | `src/henrik/` | HTTP client, Zod schemas, rate limiting | — |
| normalize | `src/normalize/` | Raw Match → derived rows (pure) | henrik (schemas only) |
| db | `src/db/` | Drizzle schema, migrations, connection | — |
| content | `src/content/` | valorant-api.com cache | db |
| stats | `src/stats/` | Query functions per Mode/Act | db |
| worker | `worker.ts`, `src/worker/` | Job loop, Sync, Backfill, reconcile, purge | config, henrik, normalize, db, content |
| app | `src/app/`, `src/components/` | Pages, shell, server action | stats, db (jobs insert only), content |

## Data flow: one Sync
```mermaid
sequenceDiagram
  participant W as Worker
  participant H as HenrikDev
  participant D as SQLite
  W->>D: claim pending sync job
  loop each active Tracked Player
    W->>H: matches v4 page 0 (size 10)
    H-->>W: full Match objects
    W->>D: insert unseen raw_matches (gzip) + normalize()
    W->>H: MMR history v2
    W->>D: append new mmr_history rows
  end
  W->>D: job done (or failed + error)
```

## Cross-cutting
- **Auth:** none; LAN-only by decision `[ADR-2]`.
- **State:** URL holds Mode, Act, tab, round; the server is the source of truth; the client only polls the latest job time and calls `router.refresh()`.
- **Errors:** Zod failures and HTTP errors fail the job with a message shown in a banner; pages keep showing saved data.
- **Storage:** gzip raw JSON (~370 KB per Match uncompressed), Matches stored once even if shared `[ADR-4 amended]`.
