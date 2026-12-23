# UI specifications

Chosen designs for every page, with the prototype variant that defines the look. Behaviour, rules and acceptance criteria live in `docs/implementation/feature-specifications/`; this file is the visual and layout spec. Screenshots: `docs/design/prototype/`. Tokens and components: `docs/design/design-system.md`.

| Page | Route | Chosen variant (`[PROTO]`) | Feature spec |
| --- | --- | --- | --- |
| Home | `/` | `home-directory-variants.tsx` D (cards + highlights) | F06 |
| Profile | `/p/[riotId]/[tab]` | `profile-variants.tsx` D (combined) | F07 |
| Match | `/m/[matchId]` | `match-variants.tsx` D (tabs + squad cards) | F08 |
| Squad | `/squad` | `squad-bragging-variants.tsx` C (hall of fame) | F09 |
| Shell | every page | `home-chrome.tsx` | F05 |

## App shell
Sticky header: logo "FRAGDEX" + small muted tagline "Valorant squad stats" · nav (Home · Squad; Matches/Agents removed for v1, C-5) · Mode select · Act select · sync chip (popover: recent jobs + "Sync now") · Admin avatar (the admin menu: opens on hover and click, links to the admin profile and Players; the only way to reach Players, which is not in the nav). Failure banner under the header only when a job failed. Tab title: "Fragdex · Valorant squad stats". Footer: Riot notice ("Fragdex isn't endorsed by Riot Games…") + "Data: HenrikDev · Assets: valorant-api.com".

## Home — player directory
- Title "The squad", subtitle "n Tracked Players · n played today".
- Grid 4 columns (lg): Admin card spans 2 columns with full agent portrait and ACS / K/D / Win%; other cards show bust portrait.
- Card: "You" label (Admin), Riot ID, plays {agent} · n Matches this Act, rank emblem + name + RR bar, "TODAY 2W 1L +27 RR" badge or "last played …", last-10 pips or "n/10 to rank".
- Below: two columns — Recent Matches (map thumb, score, who, agents, time) · Highlights (3 Award rows, icon, holder, value).

## Profile
- Hero: map splash of last Match behind, agent portrait (head and upper body, xl and up, #253) faded right; player card (else main agent icon, #249), label ("Your profile" / "Tracked Player") + Matches this Act, Riot ID; rank emblem, rank name, RR bar, peak; last-10 pips; one "Compare" button → F11 (M-3); right: Act progress card (solid RR, dashed tier steps before RR data).
- Tabs with counts: Overview · Matches · Agents · Maps · Weapons · Teammates.
- Overview: left sidebar (Top maps with thumbnails and win %, Plays with) · main: 6 stat cards (3 × 2) with sparkline and Squad Standing ("best in squad" in teal) · round impact strip (First Bloods, Clutches, Multi-kills) · top-3 agent portrait cards · Recent matches (5) with "All matches →".
- Matches: grouped by day header (W-L, avg ACS, net RR) over `MatchRow`s.
- Agents: table (agent + role, Matches, Win%, K/D, ACS, ADR, HS%).
- Maps: 4-column map-art tiles (name, win %, attack/defense split bar, Matches · ACS) that pick a map via `?map=`; the selected map shows a detail panel: K/D · ADR · HS% · avg RR, agent breakdown, squad vs solo win %, and its 5 latest Matches.
- Weapons: table (weapon art + category, kills + share, longest kill m, K/D with the weapon: kills / deaths to it, v1.1 #138 reversing M-8). No HS%.
- Teammates: table (teammate, Matches together, win%, Head-to-Head W–L) + Stacks (A-6).

## Compare (no prototype; F11)
- Chip row: selected players (avatar, Riot ID, ×) + "+ Add" popover listing other Tracked Players, max 5.
- Stat duel table: player headers (agent portrait, Riot ID, rank) as columns; rows Matches, Win%, ACS, Performance Score, K/D, ADR, HS%, KAST, First Bloods, First Deaths, Clutches won; best value per row bold in the accent colour.
- Together & Head-to-Head: pair list rows "A + B · Together N · win% bar · H2H W–L", expandable to the latest 5 Matches (`MatchRow`).
- Agents & Maps: aligned per-player columns, top 3 agents and win% per map.

## Match
- Header: map splash, "{mode} · {date} · {length}", VICTORY/DEFEAT/DRAW + score, map name, each Team's average rank.
- Tabs: Scoreboard (default) · Rounds · Economy.
- Scoreboard: "Your squad in this match" (+RR on the right) with one portrait card per Tracked Player (lobby position, crown if #1, 6 stats); then Your team / Enemy team tables (ACS, PS (Performance Score, "—" before 13.06), K, D, A, +/−, K/D, ADR, HS%, FB, FD, MK), Match MVP / Team MVP badges, Tracked rows tinted and linked.
- Rounds: round strip (icon per end type, coloured by winner, "Swap" divider at 13), legend, selected Round card (result, side, plant info, score after, both buys, kill feed with time, killer → weapon art → victim). The prototype's headshot marker is dropped: the API has no per-kill headshot flag (`docs/api/api-findings.md`).
- Economy: 4 tiles (Pistol/Eco/Half/Full won of played) + grouped bar chart of both Teams' loadout per Round (faded = lost).

## Settings — Players (`/s/[squadSlug]/settings`)
Owner-only. The Players section is this Squad's Tracked Player editor: add form (Riot ID + region) on the left, list on the right with Remove (confirm popover) and Undo (24 h). Removal hides the player from this Squad only. #166, #167 and #169 add the other sections (API Key, Members & Invite, Squad profile and danger zone). Full editor design: `docs/design/players-page-design.md` (see its superseded note).

## Squad — hall of fame
- Hero: "Squad MVP · {Act}", Admin-style portrait of the MVP, points and Awards held as amber chips, #2 and #3 chips, the points rule as small print.
- Records: 3-column cards over map art (title in amber, value, holder, context), each linking to its Match.
- Awards table: Award (icon, name, stat), holder, value, "Chasing: {player} at {value}".

## UI states (cross-page)
Specified: sync chip states, failure banner, "n/10 to rank", "not ranked yet". Not yet specified: ties in Awards (F09).

### Shared empty / loading / error pattern (M-5, decided 2026-11-27)
- **Empty**: one muted bordered box in place of the missing content: a short message saying what is missing for the current filter, plus what will fill it or a way out. Example: "No Competitive Matches in V26 · ACT VI yet" + "Play a Match or switch Act → [All-time]". Plain tone, not jokey.
- **Loading**: skeletons in the shape of the final content (Suspense fallbacks); no spinners.
- **Error**: same box with "Couldn't load this. Try again" and a retry (`router.refresh()`); sync failures stay in the header banner (F5).
- Used by every page and tab: Home, Profile tabs, Match tabs, Squad, Compare.
