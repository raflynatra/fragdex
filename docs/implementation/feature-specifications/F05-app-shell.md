# F5 · App shell (header, filters, sync status, live refresh)

> Source tags (`[G]`, `[ADR-n]`, `[SPEC §n]`, `[PROTO]`…) and assumption/missing ids (A-n, M-n, C-n) are defined in [../reviews/artifact-inventory.md](../reviews/artifact-inventory.md).


1. **Overview** — Shared header and behaviour on every page `[SPEC §4]` `[PROTO:*-D]`.
2. **User stories** — As a viewer, I switch Mode/Act once and every page follows. · As a viewer, I can see whether data is fresh.
3. **Functional requirements** — Header: logo "FRAGDEX" with tagline "Valorant squad stats" (C-1, decided 2026-11-27), nav (Home · Squad only; "Matches"/"Agents" removed for v1, C-5 decided 2026-11-27), Mode select (no search in v1, M-4 decided 2026-11-27), Act select, sync chip, Admin avatar `[SPEC §4]`; Mode/Act in URL, carried across links; sync popover with recent jobs + "Sync now"; failure banner; live refresh by polling latest job time every 10 s (A-7) and `router.refresh()` `[SPEC §4]`; browser tab title "Fragdex · Valorant squad stats"; footer with Riot "not endorsed" notice naming Fragdex `[SPEC §4]`.
4. **Business rules** — Defaults: `competitive`; newest Act with ≥ 1 non-Excluded Match `[SPEC §4]`. Act labels from valorant-api seasons (`V26 · ACT VI`) `api-contracts.md` §2.
5. **User interactions** — Select Mode/Act; open sync popover; press Sync now.
6. **UI states** — Chip idle/running/failed `[SPEC §4]`; banner only on failure.
7. **API dependencies** — `requestSync()`, `getSyncStatus()`.
8. **Data models** — `sync_jobs`, `content(kind=season)`.
9. **Validation** — Unknown `mode`/`act` params fall back to defaults (**PROPOSED**).
10. **Error handling** — Banner text per failure kind `api-contracts.md` §1.5.
11. **Acceptance criteria** — Changing Act on Home then opening a profile keeps the Act · finishing a Sync updates an open page within 10 s without losing scroll or tab.
**Open:** Mode options (**M-9**).
