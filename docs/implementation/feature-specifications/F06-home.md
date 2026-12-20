# F6 · Home — player directory (`/`)

> Source tags (`[G]`, `[ADR-n]`, `[SPEC §n]`, `[PROTO]`…) and assumption/missing ids (A-n, M-n, C-n) are defined in [../reviews/artifact-inventory.md](../reviews/artifact-inventory.md).


1. **Overview** — Gets you to a profile: one card per Tracked Player `[SPEC §4]` `[PROTO:home-directory-D]`.
2. **User stories** — As a viewer, I see at a glance who played today and how it went, and jump to any profile.
3. **Functional requirements** — Roster row (revamp #210, winner A, shared table pattern B): main agent avatar, Riot ID, rank emblem + tier-coloured name with RR (no RR bar), Win%, today's W-L and RR change or "last played …", last-10 pips, ACS, K/D; Linked Player pinned first with a "You" badge; page title is the Squad name with "N Tracked Players · Mode · Act" `[SPEC §4]`; Recent Matches list; Highlights = 3 Awards linking to `/squad` (**A-5**).
4. **Business rules** — Main agent = most-played agent in the filter (**PROPOSED**; prototype used a fixed value) · "Today" = calendar day in the Admin PC's local time zone (server process local time; `TZ` env var overrides) (M-2, decided 2026-11-27) · past Act selected: show the peak tier reached in that Act from `match_players.tier_id`, labelled "Peak · {Act}" (M-7, decided 2026-11-27) · RR change only where MMR data exists `[DN]`.
5. **User interactions** — Click card → profile; click Match → Match page; click Highlight → `/squad`.
6. **UI states** — Under 10 Matches: "n/10 to rank" `[PROTO]`; no players / no Matches: shared empty state (M-5, `ui-specifications.md` States).
7. **API dependencies** — `getDirectory`, `getAwards`, recent Matches query.
8. **Data models** — `players`, `match_players`, `matches`, `mmr_history`, `content`.
9. **Validation** — n/a.
10. **Error handling** — Stale data still shown when Sync fails (discovery default; **PROPOSED** wording).
11. **Acceptance criteria** — Matches the chosen prototype layout with real data · Linked Player always first · a player who did not play today shows "last played".
