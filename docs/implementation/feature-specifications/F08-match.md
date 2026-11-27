# F8 · Match (`/m/[matchId]`)

> Source tags (`[G]`, `[ADR-n]`, `[SPEC §n]`, `[PROTO]`…) and assumption/missing ids (A-n, M-n, C-n) are defined in [../reviews/artifact-inventory.md](../reviews/artifact-inventory.md).


1. **Overview** — Full breakdown of one Match `[SPEC §4]` `[PROTO:match-D]`.
2. **User stories** — As a player, I see how the squad did, the full scoreboard, and how each round was won or lost.
3. **Functional requirements** — Header: map art, result, score, Mode, date, length, team average ranks · Scoreboard tab (default): "Your squad in this match" cards for Tracked Players + Admin's RR change; two Team tables, all 10 players, incl. Performance Score column, Match MVP / Team MVP from API (**C-4**) · Rounds tab: strip with end type and side swap; `?round=N` shows buys and kill feed · Economy tab: win rate per buy type (thresholds in F04, A-3), per-round loadout chart.
4. **Business rules** — Rounds exclude padded `Surrendered` rounds `[DN]` · round end icons for `Elimination/Defuse/Detonate/Surrendered`; timer expiry value **M-6** · strangers are shown but not linked `[PROTO]`.
5. **User interactions** — Tab switch, round select, click Tracked Player → profile.
6. **UI states** — Match not in DB: 404 (**PROPOSED**); Excluded Match: show with a label (**PROPOSED**); non-2-Team Mode (raw only, C-6): 404 like a missing Match (**PROPOSED**).
7. **API dependencies** — `getMatchDetail`.
8. **Data models** — `matches`, `match_teams`, `match_players`, `rounds`, `round_economy`, `kills`, `mmr_history`.
9. **Validation** — `round` param within 1..rounds_played else 1 `[PROTO]`.
10. **Error handling** — As F5.
11. **Acceptance criteria** — Fixture surrender Match shows 7 rounds · MVP badge matches `metadata.mvp` · kill feed assistants come from `kills[].assistants`.
