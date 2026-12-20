# F7 · Profile (`/p/[riotId]`)

> Source tags (`[G]`, `[ADR-n]`, `[SPEC §n]`, `[PROTO]`…) and assumption/missing ids (A-n, M-n, C-n) are defined in [../reviews/artifact-inventory.md](../reviews/artifact-inventory.md).


1. **Overview** — The core page: tracker.gg-style profile per Tracked Player `[SPEC §4]` `[PROTO:profile-D]`.
2. **User stories** — As a player, I see my rank trend, form, best agents, maps, weapons and who I win with.
3. **Functional requirements** — Hero (compact band, revamp #209): identity, rank emblem, RR bar, peak rank, last-10 · Tabs as URL segments `[SPEC §4]`: Overview (sidebar top maps + plays with; stat cards ACS/Performance Score/K/D/ADR/HS%/Win%/KAST with sparkline + Squad Standing; round impact; Act progress chart (solid exact RR; dashed tier steps before RR data `[DN]`), moved here from the hero by the revamp winner A; top-3 agents; 5 latest Matches) · Matches (by day: W-L, avg ACS, net RR) · Agents · Maps (win%, attack/defense win%) · Weapons (kills, share, longest kill; no HS% `[DN]`, K/D with weapon column (M-8 dropped 2026-11-27, reversed in v1.1 #138)) · Teammates (Played Together, Head-to-Head, Stacks **A-6**).
4. **Business rules** — Old Riot IDs redirect `[SPEC §4]` · Squad Standing only for ranked players `[G]` · peak rank = highest `tier_id` in the Act; when a past Act is selected the hero shows that peak, labelled "Peak · {Act}" (M-7, decided 2026-11-27).
5. **User interactions** — Tab switch, Match click, teammate click; "Compare" button → `/compare?players={this player}` (F11; replaces Compare + Head-to-Head, M-3 decided 2026-11-27).
6. **UI states** — Player not ranked yet: "not ranked yet" under stat cards `[PROTO:profile-D]`; empty tab: shared empty state (M-5, `ui-specifications.md` States); unknown Riot ID: 404 (**PROPOSED**).
7. **API dependencies** — Stats query layer `api-contracts.md` §3.5.
8. **Data models** — All derived tables, `mmr_history`, `player_aliases`.
9. **Validation** — `riotId` param must match an alias; else 404.
10. **Error handling** — As F5.
11. **Acceptance criteria** — Every tab renders from real fixture data · Act chart shows dashed segment for Matches without `mmr_history` rows · Weapons tab lists only `type == "Weapon"`.
