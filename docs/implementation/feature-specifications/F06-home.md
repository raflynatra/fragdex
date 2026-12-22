# F6 · Home — player directory (`/`)

> Source tags (`[G]`, `[ADR-n]`, `[SPEC §n]`, `[PROTO]`…) and assumption/missing ids (A-n, M-n, C-n) are defined in [../reviews/artifact-inventory.md](../reviews/artifact-inventory.md).


1. **Overview** — Gets you to a profile: one card per Tracked Player `[SPEC §4]` `[PROTO:home-directory-D]`.
2. **User stories** — As a viewer, I see at a glance who played today and how it went, and jump to any profile.
3. **Functional requirements** — Roster row (revamp #210, winner A, shared table pattern B): main agent avatar, Riot ID, rank emblem + tier-coloured name with RR (no RR bar), Win%, today's W-L and RR change or "last played …", last-10 pips, ACS, K/D; Linked Player pinned first with a "You" badge; page title is the Squad name with "N Tracked Players · Mode · Act" `[SPEC §4]`; Recent Matches list; Highlights = 3 Awards linking to `/squad` (**A-5**).
4. **Business rules** — Main agent = most-played agent in the filter (**PROPOSED**; prototype used a fixed value) · "Today" = calendar day in the Admin PC's local time zone (server process local time; `TZ` env var overrides) (M-2, decided 2026-11-27) · past Act selected: show the peak tier reached in that Act from `match_players.tier_id`, labelled "Peak · {Act}" (M-7, decided 2026-11-27) · RR change only where MMR data exists `[DN]`.
5. **User interactions** — Click card → profile; click Match → Match page; click Highlight → `/squad`.
6. **UI states** — Viewer with no Linked Player (none set, cleared, or the player removed) and at least one active Tracked Player: a calm banner under the title (#238). A Member reads "You're not linked to a player yet. Ask the Owner to link you."; the Owner gets a link to Settings → Members. "Dismiss" is remembered per Squad and User for a year in an httpOnly cookie of that browser, set by a server action (Safari caps script-written cookies at 7 days) and read on the server so a dismissed banner never flashes; focus then moves to the page title. The account menu's "No Linked Player yet" is a link to Settings → Members for the Owner, plain text for a Member. Non-members (the Operator included) get not-found, so never see it · Under 10 Matches: "n/10 to rank" `[PROTO]`; no players / no Matches: shared empty state (M-5, `ui-specifications.md` States).
7. **API dependencies** — `getDirectory`, `getAwards`, recent Matches query.
8. **Data models** — `players`, `match_players`, `matches`, `mmr_history`, `content`.
9. **Validation** — n/a.
10. **Error handling** — Stale data still shown when Sync fails (discovery default; **PROPOSED** wording).
11. **Acceptance criteria** — Matches the chosen prototype layout with real data · Linked Player always first · a player who did not play today shows "last played".
