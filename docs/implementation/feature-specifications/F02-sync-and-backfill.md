# F2 · Sync and Backfill (ingestion)

> Source tags (`[G]`, `[ADR-n]`, `[SPEC §n]`, `[PROTO]`…) and assumption/missing ids (A-n, M-n, C-n) are defined in [../reviews/artifact-inventory.md](../reviews/artifact-inventory.md).


1. **Overview** — The worker fetches new Matches and MMR entries for every active player and pages back through history for new players `[ADR-3]` `[SPEC §8]`.
2. **User stories** — As a player, matches I just played appear without anyone doing anything. · As the Admin, a newly added friend gets their available history.
3. **Functional requirements** — Sync on worker start, every 30 min (A-7), and on `requestSync()`; page 0 of matches v4 (size 10) + MMR v2 per player; stop paging when a page holds only known Matches; Backfill pages `start += 10` until an empty page, saving `backfill_cursor` per page `[SPEC §8]`; jobs run one at a time `[ADR-3]`.
4. **Business rules** — Only the worker calls HenrikDev `[ADR-3]`. A Match is stored once even if several friends played it `[SPEC §8]`. MMR entries must be stored before they leave the 20-entry window `[DN]`. All Modes are stored raw `[SPEC §2]`; only 2-Team Matches are derived, other Modes stay raw-only (C-6, decided 2026-11-27).
5. **User interactions** — "Sync now" in the sync popover `[PROTO]`.
6. **UI states** — idle "synced Xm ago" · running "syncing ana… backfill 340/~900" · failed → banner `[SPEC §4]`.
7. **API dependencies** — matches v4, MMR v2; rate limit 30/min, cost 1 + 1 per Match `[DN]`.
8. **Data models** — `raw_matches`, derived tables, `mmr_history`, `sync_jobs`.
9. **Validation** — Zod on mapped fields `[SPEC §6]`.
10. **Error handling** — 429: wait for reset and retry; shape change: save raw, fail job with field path, banner; network/5xx: fail, retry next interval `api-contracts.md` §1.5 (statuses other than 200 **PROPOSED**).
11. **Acceptance criteria** — Running Sync twice inserts no duplicates · a restart mid-Backfill resumes from `backfill_cursor` · never exceeds 30 requests in any 60 s window · MMR rows accumulate beyond 20 over successive Syncs.
