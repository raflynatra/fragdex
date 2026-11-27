# User flows

The flows below follow the chosen designs (`docs/design/ui-specifications.md`) and feature specs (`docs/implementation/feature-specifications/`). Steps marked **(open)** depend on an unresolved item in `docs/implementation/reviews/artifact-inventory.md`.

## UF-1 · Admin adds a friend (F1, F2)
```mermaid
flowchart LR
  A[Admin adds name#tag to tracked-players.json] --> B[Worker sees file change]
  B --> C{Riot ID resolves?}
  C -- no --> W[Warning in sync popover, nothing changes]
  C -- yes --> D{PUUID already known?}
  D -- yes --> R[Rename: new alias, history kept]
  D -- no --> E[Player created, Backfill queued]
  E --> F[Sync chip shows backfill progress]
  F --> G[Friend's card appears on Home]
```
Each player in the file has its own `region` (`api-contracts.md` §3.1, M-1 decided 2026-11-27).

## UF-2 · Checking how tonight went (F6 → F7 → F8)
1. Open `/`. Cards show each friend's "Today" W-L and RR change; the Admin's card is first.
2. Click your card → Profile Overview: stat cards, round impact, latest Matches.
3. Click a Match → Match page, Scoreboard tab: "Your squad in this match" cards, then both scoreboards.
4. Switch to Rounds → pick a Round (`?round=N`) → kill feed and buys for that Round.
5. Click a friend on the scoreboard → their profile.
"Today" = calendar day in the Admin PC's local time zone (server process local time; `TZ` env var overrides) (M-2, decided 2026-11-27).

## UF-3 · Comparing within the squad (F5, F9)
1. Choose Mode and Act in the header (default Competitive, newest Act with data).
2. Open Squad → Squad MVP, Records, Awards table with who is chasing each Award.
3. Click an Award holder → their profile, same Mode and Act kept in the URL.

## UF-4 · Player removal and undo (F3)
```mermaid
stateDiagram-v2
  [*] --> active: Riot ID in config
  active --> removed: Riot ID deleted from config
  removed --> active: re-added within 24 h (no refetch)
  removed --> purged: 24 h pass
  purged --> [*]
```
Shared Matches survive the purge for the remaining friends.

## UF-5 · Fresh data while a page is open (F2, F5)
1. Worker finishes a Sync (every 30 min, at start, or after "Sync now").
2. Within 10 s the open page notices the new job time and refreshes in place; scroll and tab are kept.
3. If a job failed, a banner explains why; pages keep showing the last saved data.
