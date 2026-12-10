# F1 · Tracked Player list and identity

> Source tags (`[G]`, `[ADR-n]`, `[SPEC §n]`, `[PROTO]`…) and assumption/missing ids (A-n, M-n, C-n) are defined in [../reviews/artifact-inventory.md](../reviews/artifact-inventory.md).


1. **Overview** — The Admin lists friends in a config file; the app resolves each Riot ID to a PUUID and keeps identity stable across renames `[G]` `[SPEC §8]`.
2. **User stories** — As the Admin, I add a friend by typing their Riot ID so their history starts collecting. · As the Admin, when a friend renames, I update the name and keep their history.
3. **Functional requirements** — v1.1 `[ADR-5]`: the database owns the list; worker handles `add_player` / `remove_player` / `set_admin` jobs; the file is imported once when the database has no players. v1 behaviour: read `tracked-players.json` on worker start and on file change (`fs.watch`) `[SPEC §8]`; resolve unknown Riot IDs via account v1; insert new players and queue Backfill; record every Riot ID in `player_aliases`.
4. **Business rules** — Identity = PUUID, never Riot ID `[G]`. Same PUUID under a new Riot ID = rename `[SPEC §8]`. A Riot ID that stops resolving keeps the player and logs a warning `[SPEC §8]`. Exactly one Admin `[G]`. Only the Admin edits the list: v1 by file only, v1.1 on the Players page `[ADR-5]` (no login, `[ADR-2]`).
5. **User interactions** — v1: file edit. v1.1: Players page (add, remove, undo, set admin) `[ADR-5]`.
6. **UI states** — New player during Backfill shows progress in the sync chip `[SPEC §4]`. Player with no saved Matches yet: shared empty state (M-5, `ui-specifications.md` States).
7. **API dependencies** — HenrikDev account v1.
8. **Data models** — `players`, `player_aliases`.
9. **Validation** — File schema and rules in `api-contracts.md` §3.1, incl. `region` per player (M-1, decided 2026-11-27).
10. **Error handling** — Invalid file: keep previous list, never purge, banner (**PROPOSED**). Lookup 404: warning, no change (**PROPOSED**).
11. **Acceptance criteria** — Adding a Riot ID creates one `players` row and one `backfill` job · renaming keeps all Matches under the same PUUID and old `/p/old-name` redirects `[SPEC §4]` · a malformed file purges nothing.
