# Live smoke test (real HenrikDev API)

A manual run of Fragdex against the real HenrikDev API with your own Tracked Players. Automated tests only use fixtures and a stub; this is the one check that the real API, and real Discord and Google sign-in, still match what the code expects.

Where a step says "note what you see", the docs don't specify the result. Write down what you saw.

## 0. Prerequisites

- [ ] Node.js 22 or newer: `node --version`.
- [ ] `npm install` done and every value in `.env.local` filled in (see [README](../README.md#local-setup)). Remove `HENRIKDEV_API_KEY` for this run: you save the key in the app, in section 1.
- [ ] A HenrikDev API Key at hand, and at least 2 players to add, ideally a pair that has played together (needed for shared Matches and the Squad page).
- [ ] A second Discord or Google account with another email, for the invite in section 7.
- [ ] Use a throwaway database and status file so your real data is untouched. Set these in the shell you start the app from (a shell value wins over `.env.local`; make sure `.env.local` does not set the same variables):
  - bash: `export FRAGDEX_DB_PATH=data/smoke.db FRAGDEX_CONFIG_STATUS_PATH=data/smoke-config-status.json`
  - PowerShell: `$env:FRAGDEX_DB_PATH="data/smoke.db"; $env:FRAGDEX_CONFIG_STATUS_PATH="data/smoke-config-status.json"`
- [ ] `npm run build`, then `npm start` (web app and worker together).
- [ ] Expected: the terminal shows `[worker] running: Sync at start, every 15 min and on queued jobs` and no `[worker] fatal:` line.

Inspecting data: the app shows job progress in the sync chip in the header (recent jobs, a "Sync now" button and any unresolved Riot IDs). The `sqlite3` CLI on `data/smoke.db` is optional; the queries below need it.

## 1. Sign-in, Squad and API Key

- [ ] Open the app signed out (`PUBLIC_BASE_URL`, normally <http://localhost:3000>). Expected: the landing page, with no real player data.
- [ ] Open `/account` signed out. Expected: you are sent to sign-in, and land on Account after signing in.
- [ ] Sign in with the `OPERATOR_EMAIL` account, once with Discord and once with Google if both use that email. Expected: the same account both times.
- [ ] On the empty database, `/` offers "Create a Squad". Create one. Expected: you land on its Settings.
- [ ] Before saving a key, the banner says "API Key missing: this Squad can't sync until you add one." and adding a player is refused with "add an API Key first".
- [ ] Settings → API Key: save a wrong key. Expected: "Checking…", then "Invalid" with a reason, and the banner "API Key rejected: syncing is paused until you replace it."
- [ ] Replace it with your real key. Expected: "Checking…", then "Valid"; the banner goes away; only the last four characters are ever shown.

## 2. First player, Sync and Backfill

Source: F02, `src/worker/sync.ts`.

- [ ] Settings → Tracked Players: an empty field and `nope` are rejected with a message before anything is queued.
- [ ] Add your players one by one (Riot ID and region). Expected: each row shows "Looking up…", then "Backfill queued" or "Backfilling · N saved" with N growing, then "Active". Each player appears on Home.
- [ ] The sync chip shows the running job, later `synced just now`. The worker logs nothing per Match, so watch the chip.
- [ ] A Sync pages at most 3 pages of 10 Matches per player, then appends MMR history. The API only has the newest 20 Competitive entries, so RR history only goes back that far.
- [ ] Backfill runs one page (10 Matches) at a time and queues itself again. `select riot_id,backfill_cursor,backfill_done_at from players;` shows the cursor rising by 10.
- [ ] Backfill ends when the API returns an empty page: the job turns `done`, and the worker logs `[worker] backfill depth for <riotId>: <n> Matches paged, <m> saved`. Write down n and m.
- [ ] No job ends `failed` and no red banner shows. If one does, record its text and the worker log.
- [ ] Restart resumes: stop with Ctrl+C mid-Backfill, then run `npm start` again. The Backfill continues from the saved cursor, not from 0.
- [ ] Player cards: after the first Sync, each player's in-game card shows next to their name on Home and in their Profile banner. A player whose card could not be looked up shows their main agent, and the worker logs `could not refresh the player card of <riotId>`.

## 3. Re-sync (no duplicates)

Source: F02 acceptance criteria.

- [ ] Wait until Backfill is done for all players. Note the counts: `select count(*) from raw_matches; select count(*) from matches; select count(*) from mmr_history;`.
- [ ] Click "Sync now" in the sync chip.
- [ ] Expected: a new Sync ends `done`. The Match counts are unchanged unless you played in between, and `select match_id,count(*) from raw_matches group by 1 having count(*)>1;` returns no rows.
- [ ] `mmr_history` stays the same or grows; rows are never replaced.
- [ ] Clicking "Sync now" while a Sync is pending or running says "A sync is already queued or running" and queues nothing.
- [ ] An open page refreshes in place within about 10 s of a job finishing. Scroll position and tab are kept.

## 4. Rate limit

Source: `src/lib/henrikdev/client.ts`, [api-findings](api/api-findings.md). Free key: 30 requests/min; a matches page costs 1 + 1 per Match.

You can't force a 429 on demand. The first Backfill of several players is the likeliest trigger.

- [ ] During the first Backfill the worker may pause on its own. Expected: pauses, not errors; the job stays `running` and resumes.
- [ ] On a 429 the client waits and retries, up to 3 times, and logs nothing while waiting. A long pause with no log is expected.
- [ ] If it still gets 429 after 3 retries, the job ends `failed` and a banner shows. Expected recovery: the next 15-minute interval queues a new Sync, and a failed Backfill resumes from its cursor. Note when the banner clears.
- [ ] Record whether any 429 or other 4xx/5xx appeared.

## 5. Unknown Riot ID

Source: UF-1, `src/worker/player-jobs.ts`.

- [ ] In Settings → Tracked Players, add a player with a wrong tag. Expected: the row turns into "Could not find <riotId> in <REGION>. Nothing was changed." with a Dismiss button.
- [ ] The sync chip lists it under "Could not find these Riot IDs. Check the spelling in Settings:". Nothing else changes.
- [ ] Add the corrected Riot ID. Expected: the player is added. Note whether the wrong Riot ID stays in the chip.

## 6. Removing a Tracked Player and the 24 h undo

Source: F03, UF-4, `src/worker/purge.ts`. Use a player who shares at least one Match with another Tracked Player.

- [ ] Press Remove on that player and confirm. Expected: the row shows "Removed · 23h 59m left to undo" (or 24h 0m) with an Undo button that takes focus, and the player is gone from Home, Squad, Compare and the player search.
- [ ] Press Undo. Expected: the player and all their stats are back, with no new Backfill if theirs had finished.
- [ ] With only one player left, Remove explains "Add another player first." instead of removing them.
- [ ] Remove the player again. To avoid waiting 24 h, age the removal in the throwaway database: `update players set removed_at = removed_at - 90000000 where status='removed'; update squad_players set removed_at = removed_at - 90000000 where status='removed';` (25 h in ms).
- [ ] After the next purge check (worker start or the next 15-minute interval), a `purge` job ends `done`. The player's row, aliases and MMR history are gone, and so are Matches only they played. Matches shared with another Tracked Player still open.
- [ ] Add them again. Expected: they register as new, with a new lookup and Backfill.

## 7. Invites and Members

- [ ] Settings → Members: copy the group link. Open it signed out in another browser. Expected: it shows only the Squad name.
- [ ] Sign in there with the second account. Expected: it joins the Squad and lands on its Home.
- [ ] That Member can open Home, Profile, Match, Squad and Compare, but `/s/<squad>/settings` and `/admin` show not found.
- [ ] As the Owner, link the Member to a player under Settings → Members. Expected: the Member sees "You" on that player's row on Home.
- [ ] Create a personal link for a player nobody is linked to. Expected: it works once, and opening it again after it was used says "This invite is no longer valid".
- [ ] Regenerate the group link. Expected: the old one says "This invite is no longer valid".
- [ ] Remove the Member. Expected: the Squad's pages show not found for them, the group link changes, and the link they joined with says "This invite is no longer valid".

## 8. Pages render real data

Source: UF-2, UF-3, F06-F09, F11. Paths below are under `/s/<squad>`. Use Competitive first, with All-time and the newest Act. Switch Mode and Act in the header.

- [ ] Home: one row per Tracked Player, your Linked Player first, with rank, Win% and last 10. With no Matches in the chosen Mode and Act, a box says `No <Mode> Matches in <Act> yet`.
- [ ] Player search in the header: type part of a name and press Enter. Expected: the first match's Profile opens with Mode and Act kept.
- [ ] Profile (`/p/<name>-<tag>`): open each tab. Expected: no error page, numbers where you have played, and agent, map and weapon art. On the Act progress chart, Matches without RR are a dashed line and Matches with RR a solid one.
- [ ] Match (`/m/<matchId>`, click a Match): Scoreboard, Rounds (kill feed and buys) and Economy open. Clicking a Tracked Player on the scoreboard opens their Profile.
- [ ] Squad (`/squad`): the trophy cabinet shows the Awards and Records each player holds. Only players with 10 or more Matches in the Mode and Act are ranked.
- [ ] Compare (`/compare`): pick at least two players with "+ Add" (up to 5). With fewer than 2, `Add a friend to compare` is expected.
- [ ] Excluded Matches: custom games and Remakes are not listed on a Profile and change no stat. Opening one by its `/m/<matchId>` address shows "Excluded from stats".
- [ ] Other Modes: Modes you have played and the app has a name for are in the Mode select, and the pages work with them. Modes without a name are hidden.
- [ ] Modes with other than 2 Teams never appear anywhere and nothing errors. If you have played one, `raw_matches` has more rows than `matches`.
- [ ] Admin (`/admin`, as the Operator): Users, Squads and Sync health open and match what you did above. No API Key is shown beyond its last four characters.
- [ ] On a phone or at 390 px, no page scrolls sideways.

## Record the result

Comment on the release's GitHub issue with PASS or FAIL per section (0 to 8), the date and the commit you ran (`git rev-parse --short HEAD`). For every FAIL or "note what you see", add what you saw (banner text, worker log lines, job `error` values). Don't paste your API Key, session cookies, invite links or friends' PUUIDs.
