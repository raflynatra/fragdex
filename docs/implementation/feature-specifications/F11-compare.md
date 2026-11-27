# F11 · Compare (`/compare?players=…`)

> Source tags (`[G]`, `[ADR-n]`, `[SPEC §n]`, `[PROTO]`…) and assumption/missing ids (A-n, M-n, C-n, S-n) are defined in [../reviews/artifact-inventory.md](../reviews/artifact-inventory.md).

Added to v1 on 2026-11-27 (M-3, S-2). No prototype exists; layout below is from the decision session.

1. **Overview** — Side-by-side comparison of 2–5 Tracked Players for the current Mode and Act, plus how each pair does together and against each other. Replaces the Profile "Compare" and "Head-to-Head" buttons with one "Compare" button.
2. **User stories** — As a friend, I compare my stats with one or more friends to see who is ahead in each stat. · As a pair, we see our record in the same Party and against each other.
3. **Functional requirements** — Player chips at the top: one chip per selected player (× removes), "+ add" opens a list of the other Tracked Players; 2–5 players. · **Stat duel** table: one column per player, rows = rank (current, or "Peak · {Act}" for a past Act, M-7), Matches, Win% (W ÷ (W+L)), ACS, Performance Score, K/D, ADR, HS%, KAST, First Bloods, First Deaths, Clutches won; the best value per row is bold in the accent colour (lower is better for First Deaths; ties highlight all tied players). · **Together & Head-to-Head** pair list: one row per pair (2 players = 1 row, 5 players = 10 rows), columns Together (Matches in the same Party `[G]`, win% bar) and Head-to-Head (W–L on opposing Teams `[G]`, "—" if never), sorted by Matches together; clicking a row lists that pair's latest 5 Matches. · **Agents & Maps**: per player, top 3 agents (Matches, Win%) and win% per map, in aligned columns.
4. **Business rules** — Same formulas and exclusions as F4 (never mix Modes, Excluded Matches count in nothing) · follows the global Mode/Act filter (F5) · Together/Head-to-Head use the same queries as the Profile Teammates tab · a player with 0 Matches in the filter still gets a column showing "—" values.
5. **User interactions** — Profile hero "Compare" button → `/compare?players={thatPlayer}` with the add list open · add/remove chips (updates the URL, so the page is shareable) · click a player header → Profile · click a pair row → expand its latest Matches · click a Match → Match page.
6. **UI states** — 1 player selected: show the chip row and "Add a friend to compare" in place of the tables · 0 players in a pair's history: "—" · loading and empty states: shared empty state (M-5, `ui-specifications.md` States).
7. **API dependencies** — `getCompare(puuids, filter)` returning `{ players: ProfileSummary[], pairs: { a, b, together: { matches, wins, losses }, headToHead: { wins, losses } }[], agents, maps }`; reuses `getProfileSummary`, `getTeammateStats`, `getAgentStats`, `getMapStats`.
8. **Data models** — No new tables; derived tables from F4.
9. **Validation** — `players` = comma-separated Riot IDs in route form (`name-tag`); unknown or removed IDs and duplicates are dropped silently; more than 5 → first 5 kept.
10. **Error handling** — As F5.
11. **Acceptance criteria** — Compare columns equal each player's Profile Overview values for the same filter · each pair's Together and Head-to-Head equal the Teammates-tab row for that pair · 5 players render 10 pair rows · removing a chip updates the URL and the tables.
