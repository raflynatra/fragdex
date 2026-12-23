# Fragdex v1 specification

Status: DRAFT for approval. Date: 2026-11-27. Nothing is implemented beyond the UI prototype.

This is a consolidation, not new product thinking. Every rule below cites its source. Where the docs or the prototype are silent, the item is in section 13 (Open questions) and not invented here.

Sources: `docs/discovery/*` (requirements, glossary `[G]`, user flows), `docs/architecture/adr/001-005` `[ADR-n]`, `docs/architecture/system-architecture.md`, `docs/api/*` (`api-contracts.md` `[AC]`, `api-findings.md` `[DN]`, `data-models.md` `[DM]`), `docs/design/*`, `docs/implementation/feature-specifications/F01-F11` `[Fn]`, `docs/implementation/reviews/*` (decision log), `docs/product-technical-spec.md` `[SPEC]`, prototype under `src/` `[PROTO]`. Vocabulary follows the glossary (Tracked Player, Match, Mode, Act, Squad, Party, Stack, Removal, Sync, Backfill, Excluded Match, ...). Framework note: Next.js 16.4 with breaking changes (`AGENTS.md`); `cacheComponents: true`, `PageProps<"/route">` helpers and `export const instant = false` are already used in `src/app`. Implementers must read `node_modules/next/dist/docs/` before writing code.

## 1. Feature objectives

1. Every Tracked Player has a tracker.gg-quality profile: rank and RR history, core stats, agents, maps, weapons, teammates.
2. Every Match has a full breakdown: scoreboard, Round timeline with kill feed, economy.
3. The Squad has bragging rights: Squad MVP, Awards, Records.
4. History keeps growing while the app runs, beyond the API's own window (raw JSON kept, `[ADR-4]`).
5. Preserve the approved UI: Home `home-directory-variants` D, Profile `profile-variants` D, Match `match-variants` D, Squad `squad-bragging-variants` C, shell `home-chrome` (`docs/design/ui-specifications.md`).

Non-functional targets: LAN-only, no login `[ADR-2]` (NFR-1); at most 30 HenrikDev requests per minute (NFR-2); pages render in under 1 s with about 10 players and 10,000 Matches (NFR-4); new player's history within about 20 min (NFR-5); desktop-first, usable on a phone, dark-first (NFR-7).

## 2. Users and roles

| Role | Does | Access |
| --- | --- | --- |
| Admin | Edits the Tracked Player list (file in v1, Players page in v1.1 [ADR-5]), runs the app; exactly one, also a Tracked Player, featured first on Home `[G]` | Admin PC |
| Tracked Player / viewer | Reads Home, Profile, Match, Squad, Compare; can press "Sync now" | Same PC or home LAN, no login |

## 3. User stories

- As a viewer I see at a glance who played today and how it went, and jump to any profile `[F6]`.
- As a player I see my rank trend, form, best agents, maps, weapons and who I win with `[F7]`.
- As a player my numbers match the in-game scoreboard `[F4]`.
- As a player I see how the Squad did in a Match, the full scoreboard and how each Round went `[F8]`.
- As the Squad we see who leads each category this Act and the best single performances `[F9]`.
- As a friend I compare myself with 1-4 other Tracked Players, and see our Together and Head-to-Head records `[F11]`.
- As a viewer I switch Mode/Act once and every page follows; I can tell whether data is fresh `[F5]`.
- As a viewer, Matches I just played appear without anyone doing anything `[F2]`.
- As the Admin I add a friend by Riot ID and their available history is collected; if they rename, I update the name and history is kept `[F1]`.
- As a friend who withdraws, my data is gone within a day; as the Admin, an accidental removal is undoable within 24 h `[F3]`.

## 4. Architecture constraints (binding)

- Two processes share one SQLite file (WAL): the Next.js web app (reads, plus one job insert) and a long-lived worker that alone calls the internet and writes Match data `[ADR-2, ADR-3]`.
- The web app requests work only by inserting a row into `sync_jobs` (name per C-2); the worker polls every 2 s `[ADR-3]`. No worker HTTP endpoint, no `instrumentation.ts` loop.
- HenrikDev is the match data source (unofficial; accepted risk) `[ADR-1]`.
- Raw Match JSON is stored gzip-compressed (`node:zlib`) and is the source of truth; relational tables are a pure `normalize()` projection that can be rebuilt without API calls; a Match shared by several Tracked Players is stored once `[ADR-4 amended]`.
- Module boundaries per `system-architecture.md`: only the worker imports the HenrikDev client; `app` imports `stats`, `db` (job insert only) and `content`.
- Stack: Drizzle + better-sqlite3, Zod at the API boundary, Tailwind 4, shadcn/ui (Base UI, `render` prop not `asChild`), Recharts, Vitest, Playwright (`[SPEC §6, §10]`; most not yet in `package.json`, see Q12).
- State: URL holds Mode, Act, tab, round; server is the source of truth; the client only polls the latest job time and calls `router.refresh()`.

## 5. Functional requirements

Requirement IDs FR-1..FR-11 map to features F1..F11. Detail lives in the feature files; the contract-level statements are repeated here.

### FR-1 Tracked Player list and identity (F1)
- v1.1 [ADR-5]: the database owns the list; the Players page edits it through `add_player` / `remove_player` / `set_admin` jobs. `tracked-players.json` is imported once when the database has no players, then ignored. v1 behaviour, kept as the import format (APPROVED, `[AC] 3.1`): `{ "admin": "name#tag", "players": [{ "riotId": "name#tag", "region": "ap|eu|na|kr|latam|br" }] }`.
- Resolve unknown Riot IDs via account v1; create the `players` row and queue one `backfill` job; record every Riot ID seen in `player_aliases`.
- Same PUUID under a new Riot ID is a rename: history kept; old `/p/old-name` redirects.
- Riot ID that stops resolving: keep the player, log a warning.
- v1: no UI for editing the list. Superseded in v1.1 by the Players page [ADR-5].

### FR-2 Sync and Backfill (F2)
- Sync on worker start, every 30 min, and on `requestSync()`. Per active player: matches v4 page 0 (size 10) plus MMR history v2; stop paging when a page holds only known Matches; append new `mmr_history` rows (API returns only the newest 20 Competitive entries).
- Backfill for a new player pages `start += 10` until an empty page, saving `backfill_cursor` per page; resumes after restart; sets `backfill_done_at`.
- Jobs run one at a time. Never exceed 30 requests in any 60 s window (cost: 1 per call plus 1 per Match fetched from Riot; a `size=10` list costs 11).
- All Modes stored raw; only Matches with exactly 2 Teams are normalized and counted (C-6).

### FR-3 Removal lifecycle (F3)
- Riot ID missing from config: `status=removed`, `removed_at=now`; hidden from every page and from Sync immediately.
- Back in config within 24 h: `active`, no refetch. After 24 h: `purge` job deletes the `players` row, aliases, `mmr_history` and Matches (raw and derived) in which no other active or within-24 h removed Tracked Player appears; purge is transactional.
- A purge never runs off an invalid config read.

### FR-4 Stats engine (F4)
Server-only query layer `[AC] 3.5`, computed at request time per Mode and Act: `getProfileSummary`, `getAgentStats`, `getMapStats`, `getWeaponStats`, `getTeammateStats`, `getMatchHistory`, `getMatchDetail`, `getDirectory`, `getAwards`, `getRecords`, `getCompare`, `getSyncStatus`, with `filter = { queueId, seasonId | "all" }`. Formulas in section 7.

### FR-5 App shell (F5)
- Sticky header: logo "FRAGDEX" with tagline "Valorant squad stats", nav (Home, Squad only), Mode select (only Modes the app has a name for, #251), Act select, sync chip with popover (recent jobs and "Sync now"), Admin avatar. No search in v1.
- Failure banner under the header only when a job failed. Tab title "Fragdex · Valorant squad stats". Footer: Riot "isn't endorsed by Riot Games" notice naming Fragdex, plus "Data: HenrikDev · Assets: valorant-api.com".
- Mode and Act live in the URL (`mode`, `act`; `act=all` is All-time) and are carried across links. Defaults: `competitive`; newest Act with at least 1 non-Excluded Match.
- Live refresh: poll the latest job time every 10 s; on change `router.refresh()` keeping scroll and tab.

### FR-6 Home `/` (F6)
- Title "The squad", subtitle "n Tracked Players · n played today". 4-column grid at lg; Admin card pinned first, spans 2 columns, full portrait, ACS / K/D / Win%.
- Card: "You" label (Admin), Riot ID, main agent and Matches this Act, rank emblem, rank name, RR bar, "TODAY nW nL +RR" badge or "last played ...", last-10 pips or "n/10 to rank".
- Below: Recent Matches (map thumb, score, who, agents, time) and Highlights (3 Award rows linking to `/squad`: Top Fragger, Climber, Winner).

### FR-7 Profile `/p/[riotId]/[tab]` (F7)
- Hero: map splash of last Match, agent portrait, identity, rank, RR bar, peak, last-10 pips, one "Compare" button (to `/compare?players=<this player>`), Act progress chart (solid exact RR; dashed tier steps for Matches without RR data).
- Tabs as URL segments with counts: Overview, Matches, Agents, Maps, Weapons, Teammates.
  - Overview: sidebar (Top maps, Plays with); 6 stat cards with sparkline and Squad Standing (ACS, Performance Score, K/D, ADR, HS%, KAST; Win% dropped, Q7); round impact strip (First Bloods, Clutches, Multi-kills); top-3 agent cards; 5 latest Matches with "All matches".
  - Matches: grouped by day (W-L, avg ACS, net RR) over Match rows.
  - Agents: table (agent and role, Matches, Win%, K/D, ACS, ADR, HS%).
  - Maps: tiles (name, Win%, attack/defense split, Matches and ACS).
  - Weapons: table (art and category, kills and share, longest kill in m); only `weapon.type == "Weapon"`; no HS%. (K/D-with-weapon column added later by v1.1 #138; the bars in Agents, Weapons and Teammates were removed by #249.)
  - Teammates: table (teammate, Matches together, Win%, Head-to-Head W-L) plus Stacks.

### FR-8 Match `/m/[matchId]` (F8)
- Header: map splash, "{mode} · {date} · {length}", VICTORY / DEFEAT / DRAW with score, map, each Team's average rank.
- Tabs (`?tab=`): Scoreboard (default), Rounds, Economy.
- Scoreboard: "Your squad in this match" cards (+RR where known), then both Team tables with all 10 players (ACS, Performance Score, K, D, A, +/-, K/D, ADR, HS%, FB, FD, MK), Match MVP and Team MVP badges from the API, Tracked rows tinted and linked, strangers shown unlinked.
- Rounds (`?round=N`): strip with end-type icons, winner colour and "Swap" divider; selected Round card with result, side, plant info, score after, both buys, kill feed (time, killer, weapon art, victim, assistants). No headshot marker (no per-kill flag in API).
- Economy: 4 tiles (Pistol / Eco / Half / Full won of played) and grouped bar chart of both Teams' loadout per Round.

### FR-9 Squad `/squad` (F9)
- Hero: Squad MVP for the Act (3/2/1 points per Award placement), Awards held as amber chips, #2 and #3, points rule as small print.
- Records (all-time, each links to its Match): most kills in a Match, highest ACS in a Match, best day by net RR (since tracking began), longest win streak, most First Bloods in a Match, biggest Clutch (1vX).
- Awards table (holder, value, "Chasing: player at value"): Top Fragger (ACS), Sharpshooter (HS%), Damage Dealer (ADR), Opener (First Bloods per Match), Clutch Master (Clutches won), Team Player (KAST), Winner (Win%), Climber (RR gained this Act, tracked RR only), Grinder (Matches played).

### FR-10 Content cache (F10)
Fetch agents, maps, competitive tiers, weapons, seasons from valorant-api.com into `content`; refresh when a stored Match carries a new `metadata.game_version`. Images hot-linked from `media.valorant-api.com` (allowed in `next.config.ts`). Fetch failure keeps the previous cache. Missing row falls back to the name in the Match JSON.

### FR-11 Compare `/compare?players=...` (F11, added S-2)
- 2-5 Tracked Players for the current Mode and Act. Chip row (x removes, "+ Add" popover).
- Stat duel table: rank (current, or "Peak · {Act}"), Matches, Win%, ACS, Performance Score, K/D, ADR, HS%, KAST, First Bloods, First Deaths, Clutches won; best value per row bold in accent colour (lower is better for First Deaths; ties highlight all).
- Together and Head-to-Head: one row per pair, sorted by Matches together, expandable to latest 5 Matches. Agents and Maps: top 3 agents and win% per map per player.
- No prototype exists; layout per `ui-specifications.md`.

## 6. Business rules

From the glossary and decision log (all dated 2026-11-27 unless noted).

1. Identity is the PUUID, never the Riot ID `[G]`. Exactly one Admin.
2. Stats are never mixed across Modes `[G]`; every stat is per Mode and per Act; All-time is an Act option.
3. Excluded Matches count toward no stat: Remake (ended by surrender, at most 3 real Rounds, no RR change; approved until a real Remake is seen, A-4) and custom games (`queue.id` = `custom`, M-6).
4. Rounds played excludes padded `Surrendered` Rounds (a 1-6 surrender has 7 real Rounds, not 14) `[DN]`. Padded Rounds are not stored in `rounds`.
5. Squad Standing, Awards and leaderboards need at least 10 Matches in the Mode and Act; below that the player is greyed with "n/10 to rank" and does not compete.
6. Win% = W / (W + L); draws left out and shown as D in records (A-1).
7. Played Together = same Party (`party_id`), not merely same Team. A Stack is the exact Party set of 2+ Tracked Players; a trio Match counts for the trio's Stack and for each of its pairs' Played Together, not for the pairs' Stacks `[G]`. Head-to-Head = opposing Teams.
8. KAST trade window 3 s (A-2). Buy type per player-Round by `loadout_value`: Eco under 1,500; Half 1,500-3,899; Full 3,900 or more; Rounds 1 and 13 are Pistol (A-3).
9. Performance Score is Riot's own value, averaged over Matches that have it; "—" for older Matches (S-1). ACS is computed, Performance Score is not.
10. "Today" and day grouping use the Admin PC's local time zone (`TZ` overrides) (M-2).
11. Past Act selected: rank shown is the peak tier in that Act, labelled "Peak · {Act}" (M-7).
12. RR-based items (Climber, Best day, Act chart exact line) use tracked RR only, labelled "since tracking began" (C-7). Matches before tracking show tier steps only.
13. Match MVP and Team MVP come from `metadata.mvp` / `teams[].mvp` (C-4), not a computed "highest score".
14. Removal rules as FR-3. Raw blobs of shared Matches still contain the removed player as a participant (accepted).
15. Only people who agreed to be tracked are tracked; the app stays a small private tracker (NFR-3, HenrikDev terms).
16. Constants kept as specified (A-7): sync interval 30 min, job poll 2 s, live refresh 10 s. Awards list and Squad MVP points kept (A-8). Home Highlights = Top Fragger, Climber, Winner (A-5). Stacks on the Teammates tab (A-6).

## 7. Stat definitions

ACS = score / rounds played. ADR = damage dealt / rounds played. HS% = headshots / (head + body + leg shots). K/D and KDA from kills, deaths, assists. KAST = share of Rounds with a Kill, Assist, Survival or Trade. First Blood / First Death from `rounds[].first_blood` and earliest kill. Clutches won from `ceremony == CeremonyClutch` with `ceremony_player`. Multi-kills (3/4/5) per Round from the kill list. Longest kill from killer/victim positions (cm), null if killer position missing. Division by zero renders "–" (PROPOSED in F4, see Q9). Ties and clutch size derivation: see section 13.

## 8. Data requirements

Authoritative schema: `docs/api/data-models.md` (Drizzle, SQLite WAL).

- Players: `players` (PUUID PK, `riot_id`, `region`, `is_admin`, `status`, `removed_at`, `backfill_cursor`, `backfill_done_at`), `player_aliases`.
- Source of truth: `raw_matches` (`match_id` PK, `api_version`, `fetched_at`, `json_gzip`).
- Derived (rebuildable): `matches` (incl. `queue_id`, `mode_type`, `season_id`, `map_id`, `game_version`, `rounds_played`, `ended_by_surrender`, `is_remake`, `is_custom`, `mvp_puuid`), `match_teams`, `match_players` (all 10 players, incl. `performance_score`, `party_id`, `tier_id`), `rounds`, `round_economy`, `kills`.
- Rank, content, jobs: `mmr_history` (PK `puuid`,`match_id`), `content` (PK `kind`,`id`), `sync_jobs`.
- Indexes as proposed in `data-models.md` section 2.
- Normalize rules: decompress, Zod-validate used fields, derive in one transaction, idempotent re-run; skip derivation when `teams.length != 2`; weapon kills are `weapon.type == "Weapon"`, ability/environment kills kept for the feed; strangers' rows kept for scoreboards, only Tracked Players appear in stats.
- Config file: `tracked-players.json` (FR-1). Env: `HENRIKDEV_API_KEY` in `.env.local`.
- Storage: about 370 KB raw per Match, stored compressed. Retention: all Matches kept permanently except on purge (FR-3).

## 9. API contracts

Do not extend beyond `docs/api/api-contracts.md`. Status flags are carried over.

### 9.1 External: HenrikDev (worker only; base `https://api.henrikdev.xyz`, header `Authorization: <key>`)
| Call | Use | Status |
| --- | --- | --- |
| `GET /valorant/v1/account/{name}/{tag}` | Riot ID to PUUID and region | CONFIRMED |
| `GET /valorant/v4/by-puuid/matches/{region}/pc/{puuid}?size=1..10&start=n` | Sync (page 0), Backfill (paging); full Match objects | CONFIRMED |
| `GET /valorant/v2/by-puuid/mmr-history/{region}/pc/{puuid}` | newest 20 Competitive entries | CONFIRMED |

Rate limit 30/60 s (`x-ratelimit-*` headers). Used fields listed in `[AC] 1.3-1.4`. Not available: per-kill headshot flag, per-round credits spent, remake/custom flags.

### 9.2 External: valorant-api.com (no key)
`/v1/agents?isPlayableCharacter=true`, `/v1/maps`, `/v1/competitivetiers`, `/v1/weapons`, `/v1/seasons` (Act = `EAresSeasonType::Act`, Episode via `parentUuid`). CONFIRMED. Refresh trigger on new `game_version` is PROPOSED.

### 9.3 Internal (PROPOSED unless noted)
- `sync_jobs` row: `{ id, kind: "sync"|"backfill"|"purge", puuid|null, status: "pending"|"running"|"done"|"failed", progress: {page, matchesSaved}|null, error|null, created_at, finished_at }`; pending to running to done|failed; a failed job is followed by a new pending row at the next interval.
- Server action `requestSync()`: inserts one `sync` row unless a `pending`/`running` sync exists; returns `{ queued: boolean }`; no auth.
- Routes: `/` and `/squad` (`mode`, `act`); `/p/[riotId]/[tab]` (`riotId` = `name-tag`, last `-` splits the tag; `mode`, `act`); `/m/[matchId]` (`tab`, `round`); `/compare` (`players` comma-separated `name-tag`, 2-5; `mode`, `act`). `mode` default `competitive`; `act` default newest Act with data; `act=all` All-time.
- `getCompare(puuids, filter)` returns `{ players: ProfileSummary[], pairs: { a, b, together: {matches,wins,losses}, headToHead: {wins,losses} }[], agents, maps }`.
- There is no public HTTP API. All page data is read server-side through the stats query layer; the only write path from the web app is `requestSync()`.

## 10. UI states

Shared pattern (M-5): one muted bordered box per missing region.
- Empty: names what is missing for the current filter and how to fix it ("No Competitive Matches in V26 · ACT VI yet" / "Play a Match or switch Act -> All-time"). Plain tone.
- Loading: skeletons shaped like the final content via Suspense fallbacks; no spinners.
- Error: "Couldn't load this. Try again" with retry (`router.refresh()`); sync failures stay in the header banner.

Specific states:

| Where | State |
| --- | --- |
| Sync chip | idle "synced Xm ago"; running "syncing ana... backfill 340/~900"; failed (banner) |
| Home card | under 10 Matches "n/10 to rank" (greyed); no Matches today shows "last played ..."; no players or no Matches: empty box |
| Profile | not ranked yet; empty tab; unknown Riot ID: 404; old Riot ID: redirect |
| Match | not found: 404; Excluded Match: shown with a label (PROPOSED); non-2-Team Match: 404 (PROPOSED) |
| Squad | under 3 ranked players or no Awards: empty box; ties share the Award, all holders shown (Q1 decided) |
| Compare | 1 player: chips plus "Add a friend to compare"; 0-Match player: column of "—" |
| New player | Backfill progress in sync chip; no saved Matches: empty box |

Prototype gaps (preserve look, change plumbing): the current `src/app` pages are fixture-driven prototypes with `?variant=` switchers (`PrototypeSwitcher`), profile tabs as `?tab=` rather than `/p/[riotId]/[tab]`, header Mode/Act/sync chip as static fixtures, no `/compare` route, no DB or worker code. Production work replaces fixtures with the query layer, drops the variant switcher and rejected variants, and moves prototype atoms (`home-chrome.tsx`) into `src/components/`, without changing the approved visual design (tokens in `globals.css`, fonts in `layout.tsx`).

## 11. Error handling

| Scenario | Behaviour | Source |
| --- | --- | --- |
| Invalid `tracked-players.json` | Keep previous list, never purge, log, banner | F1, AC 3.1 (PROPOSED wording) |
| Account lookup 404 | Warning; known player kept | F1 (PROPOSED) |
| HenrikDev 429 | Wait until reset, retry same request | AC 1.5 (PROPOSED) |
| 401/403 | Fail job; banner "API key missing or invalid" | AC 1.5 (PROPOSED) |
| 5xx / network | Fail job; retry next interval; pages show last saved data | AC 1.5 (PROPOSED) |
| Response shape changed (Zod) | Raw JSON still saved; job fails with field path; banner | AC 1.5 |
| Purge failure | Job failed, retried next interval; purge transactional | F3 (PROPOSED) |
| valorant-api.com failure | Keep previous cache | F10 |
| Query error in a page | Shared error box with retry | M-5 |
| Unknown `mode`/`act` param | Fall back to defaults | F5 (PROPOSED) |
| Invalid `round` param | Fall back to round 1 | F8 |
| Compare `players` | Unknown/removed/duplicate dropped silently; more than 5 keeps first 5 | F11 |
| Unknown profile or match id | 404 | F7, F8 (PROPOSED) |

Pages always render last saved data when a Sync fails. HenrikDev's error body shape is unverified.

## 12. Authorization requirements

- No authentication, no accounts, no roles in the app `[ADR-2]`. The network boundary (Admin PC and home LAN) is the only control; the server must not be exposed to the internet. Exposing it later requires a tunnel and auth (new ADR).
- v1: admin powers exist only as write access to `tracked-players.json` on the host and `.env.local`. v1.1: the Admin also edits the list on the Players page (no login, ADR-2) [ADR-5].
- Any viewer may call `requestSync()`; it is idempotent (one pending/running sync at a time).
- Secrets: `HENRIKDEV_API_KEY` only in the worker environment (`.env.local`), never sent to the browser, never in a client bundle.
- Privacy: only consenting Tracked Players; Removal purge honours withdrawal within 24 h.

## 13. Open questions

Status after reading `docs/product-technical-spec.md` (PTS) and the owner's answers of 2026-11-27.

### Resolved

- **6. Main agent** = most-played agent within the selected Mode and Act (owner decision).
- **7. Profile Overview stat cards** (3 x 2): ACS, Performance Score, K/D, ADR, HS%, KAST. Win% is dropped from the cards (owner decision); it stays in the hero, last-10 pips and the Matches tab.
- **8. Performance Score on Home cards**: not shown. Cards show agent, Riot ID, rank, RR bar, today's W-L and last-10 pips; only the Admin card adds ACS, K/D, Win% (PTS section 4).
- **9. Zero division** displays "–" (owner decision). The Excluded Match label wording is still open (see below).
- **12. Dependencies**: Drizzle, better-sqlite3, Zod, Recharts, Vitest, Playwright and `tsx` are the chosen stack (PTS section 6); add nothing where Node's stdlib does the job. The package is renamed `fragdex` (T0.5).
- **13. Baseline** = `main`. Delete `src/app/_prototype/`, `src/components/prototype-switcher.tsx` and the prototype routes; keep the Next.js scaffold, shadcn/ui setup, palette (`globals.css`), fonts and `next.config.ts` image config. Visual reference stays branch `prototype/ui-variants` at commit `6df95be` (PTS section 12).
- **16. Worker start**: `npm start` launches `next start` and the worker together (PTS sections 6, 12).

### Partly answered

- **5. Clutches**: "Clutches played" = Rounds where the player was last alive on their Team facing 1+ opponents, from the kill timeline (PTS section 9). Still open: how clutch size (1vX) is derived for "Biggest Clutch".
- **10. HenrikDev errors**: on 429 wait for `Retry-After` / reset; a Zod shape change fails the job, shows the banner and keeps the raw JSON; failed jobs retry at the next 30-minute interval (PTS section 8). Still open: 401, 403, 404 and 5xx behaviour and the error body.
- **11. valorant-api content** is cached per patch (PTS section 5), consistent with refreshing on a new `game_version`. Still open: a schedule fallback.
- **15. Best day**: "Today" and day grouping use the Admin PC's local time zone (PTS section 4). Still open: behaviour across DST or a changed `TZ`.
- **17. Phone layout**: desktop-first; tables scroll sideways (PTS section 4). No further rules defined.

### Still open

1. ~~Award tie rule and tie handling in Squad MVP points.~~ Decided: tied players share the Award and all show as holders; tied MVP points are split the same way.
2. ~~M-9: Mode select options.~~ Decided: built from played Modes. Options come from non-Excluded Matches in the DB, label from `queue.name` (known ids may get nicer names), Competitive always listed and default; 8-team Modes stay raw-only.
3. M-6: custom-game queue id is `custom` (resolved); the Round `result` when the timer expires (assumed `""`; blocks T10.3). Needs one real recorded Match. The Remake heuristic (3 or fewer real Rounds, `Surrendered`, no RR change) is also unverified.
4. M-10: how far back the v4 match list pages (observe during the first Backfill).
5. ~~Excluded Match label wording.~~ Decided: "Excluded from stats".
6. ~~Per-Match RR change display for Matches played before tracking began.~~ Decided: show "—" with tooltip "RR not tracked before tracking began".

## 14. Acceptance criteria

Ingestion and identity
- Adding a Riot ID creates one `players` row and one `backfill` job; renaming keeps all Matches under the same PUUID and the old `/p/old-name` redirects.
- A malformed config purges nothing and shows a banner.
- Running Sync twice inserts no duplicates; restart mid-Backfill resumes from `backfill_cursor`; no 60 s window exceeds 30 requests; MMR rows accumulate beyond 20 over successive Syncs.
- Removed player is absent from Home and Squad within one config reload; re-adding within 24 h restores all stats with zero API calls; after purge a shared Match still renders for a remaining friend.
- A new player's available history arrives within about 20 min.

Stats
- For each fixture Match, ACS, K/D/A, ADR and HS% equal hand-computed values from the raw JSON; the 1-6 surrender fixture divides by 7 Rounds, not 14; a Stack trio adds 1 Match to each of its 3 pairs' Played Together and to the trio's Stack only.
- Players under 10 Matches never appear in Squad Standing, Awards or Squad MVP.
- Re-running `normalize()` over stored blobs reproduces identical derived rows.

Pages
- Home, Profile, Match, Squad match the approved prototype layouts with real data; Admin card always first; a player who did not play today shows "last played".
- Changing Act on Home then opening a profile keeps the Act; a finished Sync updates an open page within 10 s without losing scroll or tab.
- Every Profile tab renders from fixture data; the Act chart shows a dashed segment for Matches without `mmr_history`; Weapons lists only `type == "Weapon"`.
- Fixture surrender Match shows 7 Rounds; MVP badge equals `metadata.mvp`; kill-feed assistants come from `kills[].assistants`; `?round` outside 1..rounds_played falls back to 1.
- Award holders equal the top of each category's ranking for the filter; Records link to real Match ids.
- Compare columns equal each player's Profile Overview values for the same filter; each pair's Together and Head-to-Head equal the Teammates-tab row; 5 players render 10 pair rows; removing a chip updates URL and tables.
- Empty, loading and error states follow the shared pattern on every page and tab.
- Fixture season id resolves to "V26 · ACT VI"; every agent in fixtures has an icon.
- Pages render in under 1 s on the LAN with about 10 players and 10,000 Matches.

Quality gates
- Typecheck, lint and build pass; unit tests cover formulas and normalize against `tests/fixtures/henrikdev/`; E2E (Playwright) covers user flows UF-1..UF-5 in `docs/discovery/user-flows.md`.
- No `HENRIKDEV_API_KEY` in client bundles; no HenrikDev import outside the worker.

## 15. Out of scope (v1)

- Public lookup of any Riot ID; live-match overlay or desktop app; internet hosting, login or accounts; global percentiles; Riot's official API (production key and RSO) `[SPEC §2]`.
- UI for editing the Tracked Player list; header search (M-4); nav items "Matches" and "Agents" (C-5); "K/D with weapon" column (M-8; added by v1.1 #138); per-kill headshot marker (no data).
- Statistics for Modes with other than 2 Teams (stored raw only, re-derivable later).
- Exact RR history before tracking began (not available from the API).
- Worker HTTP endpoint or `instrumentation.ts` sync loop (rejected in ADR-3); hosting on Vercel (ADR-2).
- Anonymising or committing the API fixtures (they contain other players' Riot IDs; handled separately).

## 16. Suggested delivery order (from `docs/implementation/task-breakdown.md`)

M0 base cleanup, then M1 DB schema and M2 HenrikDev client in parallel, M3 normalize and M4 content cache, M5 stats queries, M6 worker, M7 app shell, M8-M11b pages (Home, Profile, Match, Squad, Compare), M12 E2E. Tasks T3.8, T5.9, T7.2 and T10.3 wait on Q3, Q1, Q2 and Q3 respectively. Suggested agent split: backend (M1-M6), frontend (M7-M11b), ui-architect (shared atoms from `home-chrome.tsx`), qa (M12 and fixtures).
