# Live smoke test (real HenrikDev API)

A manual run of Fragdex against the real HenrikDev API with your own Tracked Players. Automated tests only use fixtures and a stub; this is the one check that the real API still matches what the code expects. Spec: [R4](specs/fragdex-release-readiness-spec.md). Issue: #127.

Where the docs leave something unspecified, the step says "Not specified; note what you see". Write down what you saw.

## 0. Prerequisites

- [ ] Node.js 22 or newer: `node --version`.
- [ ] `npm install` done, `.env.local` has `KEY_ENCRYPTION_SECRET` (see [README](../README.md#setup)), and your HenrikDev API Key is saved and shows "Valid" in the Squad's Settings (API Key section). `HENRIKDEV_API_KEY` is only read once, by the migration (ADR-007).
- [ ] No file to edit: you add the players in the app in section 1 (**Manage players**, see the README). Plan at least 2 players, ideally one pair that has played together (needed for shared Matches and Squad). The first one you add becomes the admin.
- [ ] Use a throwaway database and status file so your real data is untouched. Set these in the shell you start the app from (a shell value wins over `.env.local`; make sure `.env.local` does not set the same variables):
  - bash: `export FRAGDEX_DB_PATH=data/smoke.db FRAGDEX_CONFIG_STATUS_PATH=data/smoke-config-status.json`
  - PowerShell: `$env:FRAGDEX_DB_PATH="data/smoke.db"; $env:FRAGDEX_CONFIG_STATUS_PATH="data/smoke-config-status.json"`
- [ ] `npm run build`, then `npm start` (web app and worker together). Open <http://localhost:3000>.
- [ ] Expected: the terminal shows `[worker] running: Sync at start, every 30 min and on queued jobs` and no `[worker] fatal:` line. (A missing API key shows as a "Setup problem" banner; fix `.env.local` and restart.)

Inspecting data: the repo has no query command. The app itself shows job progress: open the sync chip in the header (it lists recent jobs, a "Sync now" button and any unresolved Riot IDs). For row counts, the `sqlite3` CLI works on `data/smoke.db` if you have it installed (not a repo dependency, optional). Tables: `players`, `player_aliases`, `raw_matches`, `matches`, `match_players`, `mmr_history`, `sync_jobs`. The step expectations below can all be checked in the UI without it.

## 1. First Sync and Backfill

- [ ] On the empty database, Home shows "No Tracked Player yet" with a hint to use the admin menu. The header avatar shows "A"; open it (hover or click) and choose **Manage players**. Add your players one by one (Riot ID + region), as in section 5.

Source: F02, `src/worker/sync.ts`.

- [ ] Right after start, the sync chip shows a running job (text like `Sync · N saved` or `Sync queued`), later `synced just now`. The worker logs nothing per Match, so watch the chip.
- [ ] Each Tracked Player gets one `players` row (status `active`) and one pending/running `backfill` job. Check: sync chip, or `sqlite3 data/smoke.db "select kind,status,puuid,progress,error from sync_jobs;"`.
- [ ] The first Sync pages at most 3 pages of 10 Matches per player, then appends MMR history (only the newest 20 Competitive entries exist in the API, so RR history only goes back that far).
- [ ] Backfill runs one page (10 Matches) per job claim and re-queues itself. Chip shows `Backfilling · N saved`, N growing. Sync jobs run before backfill pages. `players.backfill_cursor` rises by 10 per page (`select riot_id,backfill_cursor,backfill_done_at from players;`).
- [ ] Backfill ends when the API returns an empty page: the job turns `done`, `backfill_done_at` is set, and the worker logs `[worker] backfill depth for <riotId>: <n> Matches paged, <m> saved`. Write down n and m (how far back the API served is listed as unverified in [api-findings](api/api-findings.md)).
- [ ] No job ends `failed`, and no red banner shows. If one does, record the banner text (`Sync failed: ...` / `Backfill failed: ...`) and the worker log.
- [ ] Restart resumes: stop with Ctrl+C mid-Backfill, run `npm start` again. A backfill left running goes back to pending and continues from the saved `backfill_cursor` (not from 0); a sync left running is marked failed with `worker restarted` and a new Sync is queued.

## 2. Re-sync (no duplicates)

Source: F02 acceptance criteria.

- [ ] Wait until Backfill is done for all players. Note the counts: `sqlite3 data/smoke.db "select count(*) from raw_matches; select count(*) from matches; select count(*) from mmr_history;"`.
- [ ] Click "Sync now" in the sync chip popover (or restart the app).
- [ ] Expected: a new Sync job ends `done`; `raw_matches` and `matches` counts are unchanged unless you played a Match in between (then they grow by exactly the new Matches). Each Match id appears once even if several friends played it: `select match_id,count(*) from raw_matches group by 1 having count(*)>1;` returns no rows.
- [ ] Expected: `mmr_history` count stays the same or grows (rows are kept and new ones appended, never replaced).
- [ ] Clicking "Sync now" while a Sync is pending or running queues nothing new (only one open Sync at a time).
- [ ] With a page open, it refreshes in place within about 10 s of a job finishing (UF-5). Scroll position and tab are kept.

## 3. Rate limit

Source: `src/lib/henrikdev/client.ts`, [api-findings](api/api-findings.md). Free key: 30 requests/min; a matches page costs 1 + 1 per Match.

You cannot force a 429 on demand. The first Backfill of several players is the likeliest trigger.

- [ ] During the first Sync/Backfill, the worker may pause on its own (it spaces requests to at most 30 per 60 s and honours `x-ratelimit-remaining`/`x-ratelimit-reset`). Expected: pauses, not errors; the chip keeps its job `running` and resumes.
- [ ] On an actual 429 the client waits (`retry-after`, else `x-ratelimit-reset`, else 60 s) and retries, up to 3 times. It logs nothing while waiting. Not specified; note what you see (a long pause with no log is expected).
- [ ] If it still gets 429 after 3 retries, the job ends `failed` with an error like `HenrikDev upstream unavailable (429) for <path>: rate limited after retries`, and the banner shows `Sync failed: ...` or `Backfill failed: ...`. Expected recovery: the next 30-minute interval queues a new Sync, and a failed Backfill is queued again and resumes from its cursor. Wait one interval and confirm the banner clears once a job succeeds. (Failed-job banner clearing: Not specified; note what you see.)
- [ ] Record whether any 429 happened, and whether any other 4xx/5xx appeared (a 401/403 means the key was rejected: the Owner sees the "API Key rejected" banner and the key shows Invalid in Settings).

## 4. Unresolvable Riot ID

Source: UF-1, `registerConfigPlayers`.

- [ ] In **Manage players**, add a player with a misspelled Riot ID (e.g. your own name with a wrong tag). Expected: the row shows "Looking up…", then turns into an error row "Could not find <riotId> in <REGION>. Nothing was changed." with a Dismiss button.
- [ ] Expected: the worker logs `[worker] could not resolve <riotId>, keeping the known player: ...`. The sync chip popover shows "Could not find these Riot IDs. Check the spelling in Manage players (admin menu, top right):" with that ID. Nothing else changes: existing players stay, no new player row.
- [ ] Also try the form validation: an empty field and `nope` are rejected with a message before anything is queued.
- [ ] Expected: while any Riot ID is unresolved, nobody is removed (a lookup problem never removes a player). Remove a different, valid player from the file at the same time only if you want to confirm this; otherwise skip.
- [ ] Add the corrected Riot ID: the warning goes away once it resolves and the player is added (section 5).

## 5. Adding a player

Source: UF-1, F02.

- [ ] In **Manage players**, add a new, valid player (Riot ID and region) and press Add player.
- [ ] Expected: the row shows "Looking up…", then "Backfill queued" / "Backfilling · N saved"; a `players` row and a Backfill job appear; the sync chip shows Backfill progress; the player's card appears on Home. Matches already stored from a friend are not fetched again (a Match is stored once).
- [ ] Rename check (optional, if you have an account that changed its Riot ID): the same PUUID under a new Riot ID keeps its row and Matches; the old Riot ID becomes an alias. Not specified how the UI shows the old name; note what you see.

## 6. Removing a Tracked Player and the 24 h undo

Source: F03, UF-4, `src/worker/purge.ts`. Use a player who shares at least one Match with another tracked player.

- [ ] In **Manage players**, press Remove on that player and confirm. Also check that the admin cannot be removed while others remain (the popover says to make another player admin first), and that Make admin moves the ring, the Admin pill and the header avatar.
- [ ] Expected: the row shows "Removed · 23h 59m left to undo" with an Undo button (focus moves to it), and the player is gone from Home, Squad, Compare and the header lists at once. `select riot_id,status,removed_at from players;` shows `removed` with a timestamp. Their data is still in the database. No new jobs for them.
- [ ] Undo: press Undo within 24 h. Expected: status `active`, `removed_at` empty, all their stats are back, and no HenrikDev call is made for them (no new account lookup or refetch; only a Backfill if theirs never finished).
- [ ] Remove again. To avoid waiting 24 h, age the removal in the throwaway database while the worker is running: `sqlite3 data/smoke.db "update players set removed_at = removed_at - 90000000 where status='removed';"` (25 h in ms). Alternatively wait 24 h with the worker running or restart it after 24 h.
- [ ] Expected after the next purge check (worker start or the next 30-minute interval): a `purge` job ends `done`; the player row, aliases and `mmr_history` rows are gone; Matches only that player was in are gone; Matches shared with another tracked player still exist and still render on the Match page and in the other friend's profile.
- [ ] Re-adding after the purge: the player registers as new (fresh lookup, new Backfill).

## 7. Pages render real data

Source: UF-2, UF-3, F06-F09, F11. Use Competitive first, All-time Act and the newest Act. Switch Mode and Act in the header.

- [ ] Home (`/`): one card per active player, the admin's card first; "Today" W-L and RR change use the PC's local calendar day. With no Matches in the chosen Mode/Act, an empty box says `No <Mode> Matches in <Act> yet`.
- [ ] Profile (`/p/<name>-<tag>`, redirects to `/overview`): open each tab: Overview, Matches, Agents, Maps, Weapons, Teammates. Expected: no error page, numbers non-zero where you have played, agent and map art load, rank emblem shown if the player is ranked. The Act progress chart: a dashed tier-step line for Matches without RR and a solid RR line once RR exists (RR only exists from the first Sync plus the 20 newest entries).
- [ ] Match (`/m/<matchId>`, click a Match in Overview or Matches): Scoreboard tab shows "Your squad in this match" and both teams; Rounds tab with a Round picked (`?round=N`) shows the kill feed and buys. Clicking a friend on the scoreboard opens their profile.
- [ ] Squad (`/squad`): Squad MVP, Records and Awards table render. With no Competitive Match shared, `No Records yet` with the hint is expected. Clicking an Award holder opens their profile with Mode and Act kept in the URL.
- [ ] Compare (`/compare`): pick at least two Tracked Players with "+ Add" (up to 5). Stat duel, agents and maps, and pair stats render. With fewer than 2 selected, `Add a friend to compare` is expected.
- [ ] Excluded Matches: if any of your Matches is a custom game, find it in a player's Matches tab. Expected: it is listed with the note "Excluded from stats", opening it shows the same note, and it does not change any stat card, Squad value or Mode list (custom is not offered as a Mode). Remakes (surrender within the first 3 real Rounds, no RR change) are Excluded the same way. If you have no custom game, play or host one and run "Sync now".
- [ ] Other Modes: if you have played Unrated, Spike Rush, Swiftplay and so on, they appear in the Mode select (named from a short list; Modes without a name there are hidden) and the pages work with that Mode selected. Not specified: how well each non-Competitive Mode's stats read; note what you see.
- [ ] Unsupported (non-2-team) Modes, such as Gauntlet / `abilitydraftarena` (8 teams): stored raw only, with no derived Match. Expected: they never appear in lists, Mode select or stats, and nothing errors. Check `select count(*) from raw_matches;` is higher than `select count(*) from matches;` if you have played one. Not specified: whether the UI says anything about them; note what you see.

## Record the result

Comment on issue #127 with PASS or FAIL per section (0 to 7), plus your date, the commit you ran (`git rev-parse --short HEAD`), and for every FAIL or "note what you see" item, what you saw (banner text, worker log lines, job `error` values). Do not paste your API key or real friends' PUUIDs.
