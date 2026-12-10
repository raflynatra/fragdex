# Profile Maps tab design (issue #139)

Source: ui-architect design, 2026-12-10. Follow the code's tokens (`rounded-lg`, `p-6`). Reuse existing components; no new shared atoms; keep it one clear layout (an over-complex prototype was rejected earlier).

## Decisions (resolved from the docs)
- **Squad vs solo:** squad Match = the Party includes at least one other active Tracked Player (`partyTeammates.length > 0`); solo = 0. Glossary: Squad = active Tracked Players as one group, "Played Together" = same Party. A Party of untracked friends counts as solo; footnote says so.
- **Avg RR:** average RR change per Match that has tracked RR (`mmr_history.rr_change` not null). Tooltip gives how many Matches it covers.
- Draws (`roundsWon === roundsLost`) are excluded from win %, as in `getProfileMapStats`.

## Layout
One picker plus one detail panel driven by `?map=<mapId>` (server-rendered, shareable, no client state).
- The existing tile grid is the picker. Each tile is a `Link` to `?map=<mapId>` carrying Mode/Act. Default selection is the most played map (`maps[0]`); unknown `map` falls back to it.
- Selecting shows that map's detail under the grid (above it below `sm`, so a tap is not hidden below the fold). Page wrapper: `flex flex-col gap-4`.
- Mode/Act come from the header selects; both tiles and detail follow them. Whole-tab empty (`maps.length === 0`) is already handled by `[tab]/page.tsx` (`EmptyBox`); render neither picker nor detail then.

## Components (all in `src/app/p/[riotId]/`)
1. **`MapsGrid`** (modify `maps-grid.tsx`): props `{ maps, selectedMapId, query, riotHref }`. Container `grid grid-cols-2 gap-3 lg:grid-cols-4`. Tile `li`: `cn("relative h-24 sm:h-36 overflow-hidden rounded-lg border bg-muted/30 tabular-nums", isSelected ? "border-primary ring-2 ring-primary" : "border-border hover:border-primary/50")`. Full-tile link `absolute inset-0 z-10 rounded-lg outline-none focus-visible:ring-2 focus-visible:ring-ring` with `scroll={false}`, `aria-current` on the selected tile, sr-only map name. Mobile: name `text-base`, win% `text-xl`, ATK/DEF line `hidden sm:flex`. Build href like `MatchRow` does (`URLSearchParams` + `set("map", id)`).
2. **`MapDetail`** (new `map-detail.tsx`): props `{ map, detail, matches, query }`. Root `<section aria-label="{name} detail" className="space-y-6 rounded-lg border border-border bg-muted/30 p-4 sm:p-6">`. Header: `h2` map name (`font-display text-lg font-semibold uppercase tracking-wider`) and `p` "{n} Matches · {win%} Win%" (`text-sm text-muted-foreground tabular-nums`), `flex flex-wrap items-baseline justify-between gap-x-4`. Then stats row, two-column block (agents + squad/solo; `grid gap-6 lg:grid-cols-2`), recent Matches.
3. **`MapStatsRow`**: `<dl className="grid grid-cols-2 gap-3 sm:grid-cols-4">`; cell `rounded-md border border-border bg-card p-3` with `dt` (`text-xs uppercase tracking-wide text-muted-foreground`) and `dd` (`mt-1 font-display text-2xl font-bold tabular-nums`). K/D `formatStat(kd, 2)`, ADR `formatStat(adr)`, HS% `formatPercent(hsPercent)`, Avg RR signed one decimal (`+7.3`; `text-win` positive, `text-loss` negative, muted for 0 or missing). Any null is `–` (en dash, as `formatStat` returns) and each cell degrades alone (the per-element empty state). Avg RR null: `title="RR not tracked before tracking began"` (string already used in `matches-list.tsx`); partial coverage: `title="Average over N of M Matches with tracked RR"`. Keep four columns, never hide a cell.
4. **`MapAgentBreakdown`**: `h3` "Agents" (`mb-2 font-display text-xs font-medium uppercase tracking-wider text-muted-foreground`); wrapper `overflow-x-auto rounded-lg border border-border bg-card`; `table aria-label="Agents on {map}" className="w-full text-sm tabular-nums"` with the `thead` classes from `agents-table.tsx`; columns Agent, Matches, Win%. Rows `border-t border-border text-right`, `p-3`; agent cell `flex items-center gap-3` with `AgentIcon size="sm"` and name. Win% `cn("p-3 font-semibold", winPercentTone(winPercent))`, null is `–`. Sort by matches desc then name; show all agents.
5. **`SquadSoloSplit`**: `h3` "Squad vs solo"; card `space-y-3 rounded-lg border border-border bg-card p-3`. Two rows (Squad, Solo): label `w-12 font-medium`, bar `h-2 flex-1 overflow-hidden rounded-full bg-muted` with `role="meter"` (`aria-label`, `aria-valuemin/max/now`, `aria-valuetext`) and `bg-primary` fill (reuse the inline bar pattern from `agents-table.tsx` / `weapons-table.tsx`), value `w-12 text-right font-semibold` + `winPercentTone`, count `w-16 text-right text-xs text-muted-foreground` ("1 Match" / "n Matches"). A side with 0 Matches: empty track, no meter role, `–`, "0 Matches"; the other side still renders. Footnote `text-xs text-muted-foreground`: "Squad = Party with another Tracked Player."
6. **Recent Matches on this map**: export the existing `MatchRow` from `matches-list.tsx`; add optional `hideMap` prop to omit the map thumbnail. `h3`/`h2` "Recent matches" styled like `LatestMatches`; 5 Matches, then subtle link "All matches →" to `/matches${query}` (not map-scoped, the Matches tab has no map filter).

Mobile (<sm): stats row 2x2; agents and squad/solo stack; `MatchRow` already hides stat columns.

## Accessibility
Keep `ul aria-label="Maps"`; each tile has an sr-only link name and `aria-current`; focus ring on the tile link; headings per block; tables have `aria-label`; meters have `aria-valuetext`; colour is never the only signal.

## Data (backend: one query per concern, filtered by puuid, queueId, seasonId via `matchFilter`, plus mapId)
`getProfileMapDetail(db, puuid, queueId, seasonId, mapId)` returns:
- `kd` = sum(kills) / sum(deaths) (deaths 0: sum(kills), as `MatchRow` does)
- `adr` = sum(damageDealt) / sum(roundsPlayed), null if 0 rounds
- `hsPercent` = sum(headshots) * 100 / sum(headshots + bodyshots + legshots), null if 0 shots
- `avgRr` = avg(mmrHistory.rrChange) over Matches where not null; `rrMatches` = their count
- `agents[]` = `{ agentId, matches, wins, losses }` (winPercent = wins / (wins + losses), draws excluded); names and icons from `getContent(db, "agent", agentId)` in the page
- `squad`, `solo` = `{ matches, wins, losses }` per the squad definition above
- Recent Matches: add optional `mapId` to `getProfileMatches` (`eq(matches.mapId, mapId)`), limit 5; party and `rrChange` fields already come with it.
Use sums over Matches, not averages of per-Match ratios, so values match the Agents tab. In `[tab]/page.tsx`: read `map` from `searchParams`, resolve `selectedMapId` (valid, else `maps[0]?.mapId`), fetch detail only when `tab === "maps"`.
Tests: the pure logic (squad/solo split, avgRr nulls, draw exclusion) lives in the query function with an in-memory DB unit test using the existing db test pattern, with hand-computed fixture values.
