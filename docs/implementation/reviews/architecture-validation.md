# Architecture validation report

Verdict: the architecture in `[ADR-1..4]` and `[SPEC §6]` holds for v1. One ADR needed a factual correction (ADR-4, storage cost). Seven risks need an owner; two decisions remain open (C-6, C-5).

## 1. Review by area

| Area | Current design (source) | Assessment |
| --- | --- | --- |
| Application | Next.js web app + separate worker, one SQLite file, Admin's PC, LAN `[ADR-2]` `[ADR-3]` | Sound for ~10 users. Two processes keep API calls and rate limiting in one place. |
| Module boundaries | Proposed in `docs/implementation/implementation-plan.md`: `config`, `henrik` (client), `normalize`, `db`, `stats`, `content`, `worker`, `app` | `normalize` and `stats` are pure / DB-only and testable without network. Rule: only `worker` imports `henrik`; `app` never does `[ADR-3]`. |
| Components | Server Components read via `stats`; client components only for selects, popover, tabs state, live-refresh poller, charts `[SPEC §4]` | Matches shadcn/Base UI setup in scaffold. Recharts is not installed yet. |
| API (external) | HenrikDev v4 + MMR v2, valorant-api.com `[ADR-1]` `[DN]` | Confirmed by fixtures. List endpoint returns full Matches → no per-match calls. |
| API (internal) | Server action `requestSync()`; no REST layer `[SPEC §6]` | Adequate; only one mutation exists. |
| Database | SQLite WAL, Drizzle, raw JSON truth `[ADR-4]` | Storage corrected to gzip (see §3). Writers: worker (bulk) and web (one `sync_jobs` insert) → needs `busy_timeout`. |
| AuthN / AuthZ | None; LAN-only `[ADR-2]` | Acceptable by decision. Consequence: anyone on the LAN can press "Sync now" (rate budget only; idempotent action limits harm). |
| State management | URL holds Mode/Act/tab/round `[SPEC §4]`; server is the source of state; client polls job time and calls `router.refresh()` | No client store needed. |
| Error handling | Zod at boundary, failed jobs + banner, stale data shown `[SPEC §8]` | Page-level empty/error states are unspecified (M-5). |

## 2. Risks

| ID | Risk | Likelihood / impact | Mitigation | Owner decision needed? |
| --- | --- | --- | --- | --- |
| R-1 | HenrikDev is unofficial; endpoints or limits change `[ADR-1]` | Medium / High | Raw JSON kept; Zod fails loudly; client isolated in one module | No |
| R-2 | 30 req/min budget shared by Sync and Backfill of several new players | High / Medium | Serial job queue; header-driven throttle; Backfill ≈ 25 Matches/min `[DN]` | No |
| R-3 | Storage growth (~370 KB/Match raw) | Certain / Medium | gzip blobs (ADR-4 amended); shared Matches stored once | No |
| R-4 | `better-sqlite3` is a native module; prebuilt binaries for Node 24 on Windows must exist, else a compiler toolchain is required | Unknown / High | Verify `npm i better-sqlite3` first in M1; fallback: Node's built-in `node:sqlite` (Drizzle supports it? **unverified**) | Yes, if install fails |
| R-5 | Next.js 16 `cacheComponents: true` may cache DB reads and show stale stats | Medium / Medium | Read bundled docs `[AGENTS]` before M7; keep pages dynamic (`instant = false` used in prototypes) and avoid `use cache` on stats | No |
| R-6 | Two writers on SQLite (worker + web insert) → `SQLITE_BUSY` | Low / Low | WAL + `busy_timeout` 5 s | No |
| R-7 | `fs.watch` on Windows fires duplicate/partial events while saving the config | High / Medium | Debounce ~500 ms; parse errors never trigger Removal (F1) | No |
| R-8 | Non-5v5 Modes (Gauntlet, 8 teams) break 2-Team tables | Certain (seen in `[FX]`) / Medium | Store raw, skip derivation | **Yes — C-6** |
| R-9 | Dev machine memory pressure stops background dev servers; orphaned `node` keeps port 3123 | Seen twice / Low | Documented in `[SPEC §12]`; check port before restart | No |
| R-10 | Fixtures contain third-party Riot IDs | Certain / Low | Anonymise before any commit | No |

## 3. ADR changes made

| ADR | Change | Reason |
| --- | --- | --- |
| 0004 | Struck the sentence "Cost: roughly double storage, which is negligible"; added an "Amended 2026-11-27" paragraph: blobs stored gzip-compressed, shared Matches stored once | Contradicted by measured data `[DN]` (~370 KB/Match). Decision itself unchanged. |
| 0001–0003 | No change | Still valid. ADR-3's `sync_job` vs `sync_jobs` naming noted as C-2, not worth an amendment. |

No new ADR is proposed yet. **C-6** (which Modes are derived) would qualify if decided against "skip non-2-team Modes", because it changes the data model.

## 4. Unresolved architectural decisions

1. **C-6** — derive only `teams.length == 2` Matches? (recommended: yes)
2. **R-4** — SQLite driver if `better-sqlite3` cannot install on Node 24/Windows.
3. **C-5** — keep or drop "Matches" / "Agents" nav pages for v1 (affects routes, not architecture).
