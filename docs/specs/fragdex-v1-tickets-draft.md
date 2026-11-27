# Fragdex v1 tickets (DRAFT, not approved, no GitHub issues created)

Basis: `docs/specs/fragdex-v1-spec.md`. An existing plan exists in `docs/implementation/task-breakdown.md` (T-numbered, layer-by-layer, M0-M12). Deviation: those tasks are horizontal (client, then normalize, then stats, then worker, then pages), so nothing is demoable until M7. This draft regroups the same T-tasks into vertical slices, ids S01-S42, each listing the T-ids it covers ("Covers"). Every T-task is covered at least once (T7.6 Search stays dropped). Milestone names are new (K1-K9) to avoid clashing with the plan's M0-M12.

Conventions: "Blocked by Q#" refers to spec section 13 "Still open" items (Q1 Award tie rule, Q2 Mode select options, Q3 custom-game queue id and timer-expiry Round result, Q4 Backfill depth (observation only, blocks nothing), Q5 Excluded Match label wording, Q6 pre-tracking per-Match RR display, Q-clutch = clutch size 1vX derivation (partly answered item 5)). Every ticket ends with typecheck, lint and tests green and is left uncommitted. Implementers read `node_modules/next/dist/docs/` first (AGENTS.md).

## A. Milestones

- K1 Tracer bullet (S01-S05): one Tracked Player from config through worker Sync to a Home card with real ACS and K/D.
- K2 Ingestion complete (S06-S11): recurring Sync, MMR history, Backfill, config reconcile, Removal, rounds/kills data, Excluded Matches.
- K3 Shell and content (S12-S17): content cache, shell frame, Act/Mode URL state, sync chip, live refresh.
- K4 Home complete (S18-S19).
- K5 Profile (S20-S29).
- K6 Match (S30-S32).
- K7 Squad (S33-S35).
- K8 Compare (S36-S38).
- K9 Hardening (S39-S42): fixtures, seed, E2E, performance/security gates (S39 can start on day 1).

## B. Tickets

Parallel-safe = can run alongside other ready tickets without overlapping files.

**S01 Base cleanup and tooling** | K1 | Blocked by: none | Covers T0.1, T0.2, T0.3 (without worker launch), T0.5, T1.1
Delivers: prototype removed, four routes are placeholders, stack deps added, package renamed `fragdex`, scripts for test/e2e/migrate, proof that SQLite driver opens a file on this Node/Windows.
- Prototype folders, switcher and variant routes gone; placeholders for Home, Profile, Match, Squad render
- Typecheck, lint, build pass; test runner runs one trivial test
- SQLite driver opens a file here; if not, stop and report (R-4)
- Palette, fonts, image config untouched
Refs: ADR-2; AC 3.4; spec section 10 "Prototype gaps". Parallel-safe: yes (first ticket; everything else waits).

**S02 Database foundation** | K1 | Blocked by: S01 | Covers T1.2-T1.4
Delivers: every table and index from data-models, WAL connection helper, migrations.
- Migrate on an empty and an in-memory database creates all tables and indexes
- WAL, busy timeout 5000, foreign keys on
- Shared Match stored once; mmr_history key is player and Match
Refs: ADR-2, ADR-4; DM sections 1-2. Parallel-safe: yes with S03.

**S03 HenrikDev client** | K1 | Blocked by: S01 | Covers T2.1-T2.4
Delivers: typed account, matches and MMR fetchers, Zod shape checks, header-driven throttle, typed errors, lint rule that only the worker may import it.
- All three recorded fixtures parse
- Simulated run never sends more than 30 requests in any 60 s window; 429 waits and retries
- Missing key, not found, shape changed, upstream down are distinct errors; shape change reports the field path
- Key never reachable from client code
Refs: ADR-1, ADR-3; AC 1.1-1.5, 9.1. Parallel-safe: yes with S02.

**S04 Normalize core** | K1 | Blocked by: S02, S03 | Covers T3.1-T3.3, T3.6 (single Match), T3.7
Delivers: gzip raw store plus Match, Team and all-10-player rows derived idempotently.
- Raw Match round-trips through gzip
- 1-6 surrender fixture gives 7 rounds played, not 14
- Matches with other than 2 Teams stored raw, not derived
- Re-running on the same Match yields identical rows
Refs: ADR-4; DM section 3; glossary Match, Team, Round. Parallel-safe: no (owns normalize files; S10 extends them).

**S05 Tracer: one Tracked Player, config to Home** | K1 | Blocked by: S02, S03, S04 | Covers T6.1 (basic), T6.2 (new player), T6.3, T6.4 (page 0, no stop rule), T5.2 (ACS, K/D only), T8.1 (minimal card), `npm start` runs web and worker
Delivers: with one Riot ID in the config file and an API key, starting the app resolves the Tracked Player, the worker Syncs their latest Matches into the database, and Home shows that Tracked Player's card with real ACS and K/D and recent Match count.
- Worker resolves Riot ID to PUUID, creates player row, queues one Sync job and marks it done or failed
- Raw JSON and derived rows saved for the fetched Matches
- Home lists the Tracked Player with Riot ID, ACS, K/D from stored data
- ACS and K/D equal hand-computed values for a fixture Match
- Single command starts web and worker together
Refs: ADR-2, ADR-3; AC 3.1, 3.2, 3.5; glossary Tracked Player, Riot ID, PUUID, Sync, Admin. Parallel-safe: no.
Split note: could be 05a worker slice (verify in database) and 05b Home slice.

**S06 Recurring Sync with MMR history** | K2 | Blocked by: S05 | Covers T6.4 (full), T6.6, job claim for `requestSync` rows
Delivers: Sync at start, every 30 min and on a queued job; stops paging at a page of known Matches; MMR rows accumulate.
- Running Sync twice inserts no duplicates
- MMR rows grow beyond the newest 20 across Syncs
- A job inserted by hand within 2 s is picked up; failed job followed by new pending row next interval
- Never more than 30 requests per 60 s
Refs: ADR-3; AC 1.5, 3.2; glossary Sync. Parallel-safe: no (owns Sync files).

**S07 Backfill (resumable)** | K2 | Blocked by: S06 | Covers T6.5
Delivers: new Tracked Player's older Matches paged in until an empty page; cursor saved per page; resumes after restart.
- New player gets exactly one backfill job
- Restart mid-Backfill resumes at the saved cursor; completion sets done time
- History depth observed and recorded (Q4, observation only)
- Progress (page, Matches saved) visible in the job row
Refs: ADR-3; AC 3.2; F2; glossary Backfill. Parallel-safe: no.

**S08 Config reconcile and renames** | K2 | Blocked by: S05 | Covers T6.1 (full), T6.2
Delivers: edit the config file while running and the list updates; renames keep history; bad file changes nothing.
- Malformed or invalid file keeps previous list, logs, never purges, exposes a failure for the banner
- Same PUUID under new Riot ID keeps Matches and records the old name as alias
- Unresolvable Riot ID keeps known player and logs warning
- Rapid saves handled by debounce
Refs: AC 3.1 (approved format); ADR-3; glossary Riot ID, PUUID. Parallel-safe: yes with S06/S10 (config files only).

**S09 Removal lifecycle** | K2 | Blocked by: S06, S08 | Covers T6.7, hide-removed in Home
Delivers: removed player vanishes from Home and Sync at once; re-add within 24 h restores with zero API calls; purge afterwards keeps shared Matches.
- Removed player absent from Home on next reload
- Re-add within 24 h: active again, no refetch
- After 24 h purge deletes player, aliases, mmr_history and unshared Matches, transactionally
- A shared Match still renders for the remaining friend; no purge off invalid config
Refs: ADR-3, ADR-4; glossary Removal. Parallel-safe: no.

**S10 Rounds, economy, kills and Remake data** | K2 | Blocked by: S04 | Covers T3.4, T3.5, T3.6 (rebuild-all), T3.8 (Remake only)
Delivers: derived Round, economy and kill rows including assistants and distance; Remake flag; rebuild all derived tables from stored raw with no API calls.
- Damage sums match API totals on fixtures; Rounds 1-based and padded surrender Rounds not stored
- Rebuild-all reproduces identical rows
- Remake flagged for surrender within 3 real Rounds with no RR change (heuristic still unverified)
Refs: ADR-4; DM section 3; glossary Round, Remake, Excluded Match. Parallel-safe: no with S04 (normalize files), yes with S06-S08. Backend-only by nature; consumed by S23, S26, S27, S31, S32, S33.

**S11 Custom game exclusion** | K2 | Blocked by: S10, **Q3 (custom-game queue id)** | Covers T3.8 (is_custom)
Delivers: custom games flagged as Excluded Match and absent from stats.
- A recorded custom Match is flagged; stats ignore it
Refs: glossary Excluded Match. Parallel-safe: yes once unblocked.

**S12 Content cache with Home agent icons** | K3 | Blocked by: S05 | Covers T4.1-T4.3
Delivers: agents, maps, tiers, weapons, Acts cached; refresh on new game version; Home card shows main agent (most played in the Act) icon.
- Fixture season id shows "V26 · ACT VI"
- Fetch failure keeps previous cache; missing row falls back to name in Match JSON
- New game_version triggers refresh
- Every fixture agent has an icon
Refs: AC 2, 9.2; glossary Act, Mode. Parallel-safe: yes (own module).

**S13 App shell frame and shared states** | K3 | Blocked by: S01 | Covers T7.1, T7.7
Delivers: sticky header (logo, tagline, Home/Squad nav, Admin avatar), footer notices, tab title, shared empty/loading/error box.
- Header, nav and footer match approved design; no Matches/Agents/search items
- Footer has the Riot notice naming Fragdex and data credits
- Error box retries by refreshing
Refs: F5; C-1, C-5, M-4, M-5. Parallel-safe: yes (layout files; S05 touches only the Home page).

**S14 Act select and filter plumbing** | K3 | Blocked by: S12, S13 | Covers T5.1, T7.2 (Act part)
Delivers: Act select in URL carried across links; default newest Act with a non-Excluded Match; filter helper that excludes Excluded Matches; Home uses it.
- Changing Act on Home then opening a profile link keeps it
- Unknown params fall back to defaults; `act=all` is All-time
- Excluded Matches counted in no stat
Refs: AC 3.4, 3.5; glossary Act, Mode, Excluded Match. Parallel-safe: no (touches shell and Home).

**S15 Mode select options** | K3 | Blocked by: S14, **Q2 (Mode list and labels)** | Covers T7.2 (Mode part)
Delivers: Mode select with agreed options; stats never mixed across Modes.
- Select lists the agreed Modes with agreed labels; default Competitive
- Switching Mode changes Home numbers
Refs: glossary Mode. Parallel-safe: yes once unblocked.

**S16 Sync chip, popover, Sync now and failure banner** | K3 | Blocked by: S06, S13 | Covers T7.3
Delivers: header chip showing idle/running/Backfill progress, popover with recent jobs and Sync now, banner only on failed job or invalid config.
- Pressing Sync now queues at most one pending/running sync and returns queued true/false
- Chip text shows "synced Xm ago" and progress while running
- Failed job (including missing API key) shows the banner
Refs: ADR-3; AC 3.2, 3.3; F5. Parallel-safe: yes with S14 only if files do not overlap (header), otherwise no.

**S17 Live refresh** | K3 | Blocked by: S16 | Covers T7.4
Delivers: finished Sync updates an open page within 10 s without losing scroll or tab.
- Poll of latest job time every 10 s; refresh only on change
- Scroll and tab preserved
Refs: F5; ADR-3. Parallel-safe: yes.

**S18 Home directory cards complete** | K4 | Blocked by: S06, S12, S13, S14 | Covers T8.1, T5.3, atoms RankEmblem, AgentIcon, ResultPips, RrProgress
Delivers: full Squad grid: Admin card first and double width, rank emblem and RR bar, TODAY badge or last played, last-10 pips or "n/10 to rank".
- Title and subtitle counts match data; "Today" uses Admin PC time zone
- Under 10 Matches greyed with "n/10 to rank"
- Win% = W/(W+L), draws excluded; no Performance Score on cards
- Empty state when no players or Matches
Refs: F6; AC 3.5; glossary Squad, Admin, Tracked Player. Parallel-safe: no (Home page).

**S19 Home Recent Matches** | K4 | Blocked by: S14, S13 | Covers T8.2
Delivers: Recent Matches list with map thumb, score, who, agents, time, linking to Match pages.
- Squad's latest Matches in selected Mode and Act; empty box otherwise
Refs: F6. Parallel-safe: no (Home page); can run before S18 if sequenced.

**S20 Profile route and hero** | K5 | Blocked by: S08, S14, S18 | Covers T9.1, T9.2 (hero without chart)
Delivers: `/p/[riotId]/[tab]` with hero (splash, agent, rank, RR bar, peak, last-10), old-name redirect, 404 on unknown.
- Old Riot ID redirects to current; unknown is 404
- Past Act shows "Peak · {Act}" rank
- Tabs are URL segments with counts; not ranked yet and empty tab states shown
Refs: AC 3.4; F7; glossary Riot ID, Act. Parallel-safe: no.

**S21 Act progress chart** | K5 | Blocked by: S20, S06 | Covers T5.11, T9.2 (chart)
Delivers: Recharts chart, solid exact RR, dashed tier steps for Matches without RR.
- Dashed segment shown for Matches without mmr_history
- Labelled "since tracking began"
Refs: F7; C-7; glossary Act. Parallel-safe: yes with S22 if separate components.

**S22 Overview stat cards** | K5 | Blocked by: S20 | Covers T5.2 (ADR, HS%), T5.6, T5.13, T9.3 (cards)
Delivers: 6 cards (ACS, Performance Score, K/D, ADR, HS%, KAST) with sparklines.
- Values equal hand-computed fixture values; KAST trade window 3 s
- Performance Score averaged over Matches that have it, "—" otherwise; zero division shows "–"
- Surrender fixture divides by 7 Rounds
Refs: F4, F7; glossary KAST, Performance Score. Parallel-safe: no (Overview page).

**S23 Round impact strip** | K5 | Blocked by: S10, S22 | Covers T5.4, T5.5, T9.3 (strip)
Delivers: First Bloods, Clutches, multi-kills on Overview.
- Counts match hand-computed fixture values
- Clutches won from ceremony; Clutches played from kill timeline
Refs: F4; glossary First Blood, Clutch. Parallel-safe: no.

**S24 Matches tab and latest Matches** | K5 | Blocked by: S20 | Covers T9.4, Overview "5 latest" 
Delivers: Matches grouped by day with W-L, avg ACS, net RR; 5 latest on Overview with "All matches".
- Day grouping uses Admin PC time zone
- Match rows link to Match page; RR shown where known (pre-tracking display see Q6)
Refs: F7; M-2. Parallel-safe: yes with S25-S28 (separate tab files). **Partly blocked by Q6** (display only).

**S25 Agents tab and top-3 agents** | K5 | Blocked by: S20, S12 | Covers T5.7 (agents), T9.5 (Agents), Overview agent cards
Delivers: Agents table and top-3 cards. Acceptance: share bar, Win%, K/D, ACS, ADR, HS% per agent; main agent equals most played; icons present.
Refs: F7; AC 3.5. Parallel-safe: yes.

**S26 Maps tab and Top maps** | K5 | Blocked by: S20, S10 | Covers T5.7 (maps), T9.5 (Maps), sidebar Top maps
Delivers: map tiles with Win%, attack/defense split. Acceptance: split from Rounds; Matches and ACS per map.
Refs: F7. Parallel-safe: yes.

**S27 Weapons tab** | K5 | Blocked by: S20, S10, S12 | Covers T5.7 (weapons), T9.6
Delivers: weapon table. Acceptance: only `type == "Weapon"`; kills bar and share; longest kill in m (blank if killer position missing); no HS% or K/D columns.
Refs: F7; M-8. Parallel-safe: yes.

**S28 Teammates tab, Stacks and Plays with** | K5 | Blocked by: S20 | Covers T5.8, T9.7, sidebar Plays with
Delivers: Played Together, Head-to-Head, Stacks.
- Played Together = same Party, not same Team
- A trio Match adds to each pair's Played Together and only the trio's Stack
- Head-to-Head counts opposing Teams
Refs: F7; A-6; glossary Played Together, Stack, Head-to-Head, Party. Parallel-safe: yes.

**S29 Squad Standing** | K5 | Blocked by: S22, **Q1 (tie rule, if ties affect Standing)** | Covers T5.9 (Standing part)
Delivers: Squad Standing on stat cards.
- Players under 10 Matches excluded and greyed
- Ties follow the decided rule
Refs: F4, F7; glossary Squad Standing. Parallel-safe: yes once unblocked.

**S30 Match page: header and Scoreboard** | K6 | Blocked by: S04, S12, S13 | Covers T10.1, T10.2, getMatchDetail
Delivers: `/m/[matchId]` with header, squad cards, both Team tables (10 players), API Match MVP and Team MVP badges, tracked rows tinted and linked.
- Unknown or non-2-Team Match is 404; Excluded Match shown with a label (**wording blocked by Q5**)
- MVP badges equal `metadata.mvp` and `teams[].mvp`; strangers unlinked
- +RR on squad cards where known (**Q6** for older Matches)
- Surrender fixture shows 7 Rounds
Refs: F8; ADR-4; glossary Match, Team, Excluded Match. Parallel-safe: yes with all K5 tickets.

**S31 Rounds tab** | K6 | Blocked by: S30, S10, **Q3 (timer-expiry Round result)** | Covers T10.3
Delivers: Round strip, `?round=N`, buys, kill feed with assistants.
- Invalid round falls back to 1
- Kill feed assistants from kills data; no headshot marker
- Timer-expiry icon per decided result value
Refs: F8; glossary Round. Parallel-safe: yes with S32.

**S32 Economy tab** | K6 | Blocked by: S30, S10 | Covers T5.12, T10.4
Delivers: Pistol/Eco/Half/Full tiles and loadout chart. Acceptance: Eco under 1,500, Half 1,500-3,899, Full 3,900+; Rounds 1 and 13 are Pistol; chart shows both Teams per Round.
Refs: F8; A-3. Parallel-safe: yes.

**S33 Squad page and Records** | K7 | Blocked by: S06, S10, S13, S14 | Covers T5.10, T11.2
Delivers: `/squad` with Records shelf, each linking to its Match.
- Most kills, highest ACS, best day by net RR, longest win streak, most First Bloods link to real Matches
- RR-based items labelled "since tracking began"
- Biggest Clutch (1vX) **blocked by Q-clutch size derivation**; ship other five first
Refs: F9; C-7; glossary Record, Squad. Parallel-safe: yes with K5/K6.

**S34 Awards table** | K7 | Blocked by: S33, S23, **Q1 (Award tie rule)** | Covers T5.9 (Awards), T11.3
Delivers: nine Awards with holder, value, "Chasing".
- Holders equal top of each ranking for filter; under 10 Matches excluded; under 3 ranked players shows empty box
- Climber uses tracked RR only
Refs: F9; glossary Award. Parallel-safe: no.

**S35 Squad MVP hero and Home Highlights** | K7 | Blocked by: S34, S19, **Q1 (ties in MVP points)** | Covers T11.1, T8.3
Delivers: Squad MVP (3/2/1 points), #2 and #3, Home Highlights (Top Fragger, Climber, Winner) linking to Squad.
- Points rule in small print; Awards as chips
Refs: F9, F6; A-5, A-8. Parallel-safe: no.

**S36 Compare: route, chips, stat duel** | K8 | Blocked by: S20, S23, S14 | Covers T11b.1-T11b.3, T9.8 (Compare button)
Delivers: `/compare?players=` with chip row, duel table, best value highlighted; Profile Compare button.
- Unknown/removed/duplicate dropped, more than 5 keeps first 5; removing a chip updates URL
- Columns equal each Profile Overview value; First Deaths lowest wins, ties highlight all
- 1 player shows "Add a friend to compare"
Refs: F11; AC 3.5, 9.3; glossary Squad. Parallel-safe: yes.

**S37 Compare: Together and Head-to-Head** | K8 | Blocked by: S28, S36 | Covers T11b.4
Delivers: pair rows sorted by Matches together, expand to latest 5. Acceptance: equals Teammates-tab row; 5 players give 10 pairs.
Refs: F11. Parallel-safe: yes with S38.

**S38 Compare: Agents and Maps** | K8 | Blocked by: S25, S26, S36 | Covers T11b.5
Delivers: top 3 agents and win% per map per player. Acceptance: values equal Agents/Maps tabs.
Refs: F11. Parallel-safe: yes with S37.

**S39 Anonymise fixtures** | K9 | Blocked by: none | Covers T0.4
Delivers: other players' Riot IDs replaced, PUUID consistency kept. Acceptance: no real third-party Riot IDs; fixtures still parse and tests pass.
Refs: spec section 15. Parallel-safe: yes (only test fixtures; but S03/S04 tests read them, so merge between runs).

**S40 Fixture seed database** | K9 | Blocked by: S10, S39 | Covers T12.1
Delivers: seed command builds a fixture database for dev and E2E. Acceptance: all fixture Matches normalized; deterministic.
Parallel-safe: yes.

**S41 Playwright flows UF-1..UF-5** | K9 | Blocked by: S40 and all pages (S19, S31, S32, S35, S38) | Covers T12.2
Delivers: each page renders, filters change numbers, tabs and `?round=` work, old Riot ID redirects. Parallel-safe: no.

**S42 Performance and security gates** | K9 | Blocked by: S40, S41 | Delivers: NFR-4 check with about 10 players and 10,000 synthetic Matches under 1 s; no API key in client bundle; no HenrikDev import outside worker. Parallel-safe: yes with S41.

## C. Dependencies

```mermaid
flowchart TD
  S01 --> S02 & S03 & S13
  S02 --> S04
  S03 --> S04
  S02 & S03 & S04 --> S05
  S05 --> S06 & S08 & S12
  S06 --> S07
  S06 & S08 --> S09
  S04 --> S10
  S10 --> S11
  S12 & S13 --> S14
  S14 --> S15
  S06 & S13 --> S16 --> S17
  S06 & S12 & S13 & S14 --> S18
  S14 & S13 --> S19
  S08 & S14 & S18 --> S20
  S20 & S06 --> S21
  S20 --> S22 & S24 & S25 & S28
  S20 & S10 --> S26 & S27
  S10 & S22 --> S23
  S22 --> S29
  S04 & S12 & S13 --> S30
  S30 & S10 --> S31 & S32
  S06 & S10 & S13 & S14 --> S33
  S33 & S23 --> S34
  S34 & S19 --> S35
  S20 & S23 & S14 --> S36
  S28 & S36 --> S37
  S25 & S26 & S36 --> S38
  S10 & S39 --> S40
  S40 & S19 & S31 & S32 & S35 & S38 --> S41
  S40 & S41 --> S42
  Q1{{Q1 tie rule}} -.-> S29 & S34 & S35
  Q2{{Q2 Mode list}} -.-> S15
  Q3{{Q3 queue id / timer result}} -.-> S11 & S31
  Q5{{Q5 label}} -.-> S30
  Q6{{Q6 RR pre-tracking}} -.-> S24 & S30
  QC{{Q clutch size}} -.-> S33
```

Frontier (ignoring open questions):
- Can start immediately: S01, S39.
- After S01: S02, S03, S13 (parallel).
- After S02+S03: S04, then S05 (K1 done).
- After S05: S06, S08, S12 (parallel); S10 after S04 (can run alongside S05 onward).
- After S06: S07, S16, then S17. After S06+S08: S09.
- After S12+S13: S14, then S19; S18 after S06, S12, S13, S14.
- After S18 (and S08, S14): S20; then S21, S22, S24, S25, S28 parallel; S26, S27 also need S10; S23 after S10+S22.
- After S04, S12, S13: S30 (can overlap K5); then S31, S32 (need S10).
- After S33 prerequisites (S06, S10, S13, S14): S33; then S34 (+S23), S35.
- After S20+S23: S36; then S37 (needs S28) and S38 (needs S25, S26).
- After S10+S39: S40; then S41, S42.

## D. Blocked by open questions

- Q1 Award tie rule (and Squad MVP ties): S29 (if Standing ties), S34, S35.
- Q2 Mode select options: S15.
- Q3 custom-game queue id: S11; timer-expiry Round result: S31. Also Remake heuristic unverified (S10 ships it as approved A-4).
- Q5 Excluded Match label: wording in S30 (can ship with placeholder only if approved).
- Q6 pre-tracking RR display: S24, S30 (display detail only).
- Q-clutch size derivation: Biggest Clutch record in S33 (S33 can ship five records).
- Q4 Backfill depth: observation in S07, blocks nothing.

## E. Granularity doubts for the user

1. S05 is the biggest ticket; split into worker slice and Home slice?
2. S02, S03, S10 are backend-only foundations; kept separate because of reuse and parallelism. Fold S10 into S23/S26/S27/S31/S32 consumers instead?
3. Shared atoms are built inside their first consumer (S18, S22) rather than a standalone ui-architect ticket; accept?
4. S06/S07 could merge (both in Sync code); kept apart for size.
5. S22/S23 could merge into one Overview ticket; S25-S28 tab tickets could merge into two.
6. Compare tickets S37/S38 could merge; S36 might be split between stat duel and chips.
7. S41 could be split per flow (one E2E per user flow added with its page ticket instead).
8. Renumbering: keep the plan's T-ids as the canonical ids and use S-ids only as groupings?
