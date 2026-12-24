# Fragdex v1.1 (spec and ticket draft)

Status: approved (owner, 2026-12-08). Baseline: v0.1.0 (`54be543`, first published as v1.0.0). Still local-only (ADR-2: LAN, no accounts, no hosting).

## Decisions (owner, 2026-12-08)

1. Scope: small fixes, tracked-player editor, K/D with weapon column, richer Profile Maps tab, robustness.
2. Editor: the **database owns the Tracked Player list**. The app changes it by inserting job rows the worker handles (ADR-3 mechanism), not by writing `tracked-players.json`.
3. `tracked-players.json` becomes a **one-time import**: if the DB has no players, the worker imports the file on start, then ignores it.
4. Maps tab adds: per-map agent breakdown, per-map stats row (K/D, ADR, HS%, avg RR), recent Matches per map, squad vs solo win % per map.
5. Not in v1.1: header search (M-4) and Matches/Agents nav pages (C-5); both stay as decided in v1.

## Assumptions (confirm or correct)

- No auth on the editor; the LAN boundary is the only control (ADR-2). Anyone who can open the app can edit the list.
- The admin (featured first on Home) is stored in the DB and changeable in the editor; there is always exactly one admin, who must be a Tracked Player.
- Adding a player = Riot ID + region (`ap|eu|na|kr|latam|br`). The worker resolves it (account lookup), then Backfills. An unresolvable ID leaves nothing changed and shows the existing "could not find" warning in the sync popover.
- Removal keeps the 24 h undo and the purge job unchanged (F03); only the trigger moves from "deleted from the file" to "removed in the editor".
- `HENRIKDEV_API_KEY` stays in `.env.local`; the editor never touches it.

## Findings the spec relies on

- `kills` already stores `weapon_id`, `weapon_name`, `weapon_type`, so the weapon K/D column needs no new data.
- `sync_jobs.kind` is `sync | backfill | purge`; the editor needs new kinds (for example `add_player`, `remove_player`), which is a schema migration.
- Config code: `src/config/tracked-players.ts`, `src/config/config-status.ts`, `src/worker/reconcile.ts`, `src/worker/purge.ts`. Specs to amend: v1 spec §5 and §15, F01, F03, README, `docs/smoke-test.md`; new ADR-5 for the source-of-truth change.

## Tickets

### V1 Small fixes (`fix`)
`src/lib/henrikdev/client.ts:79` says ".env"; the code and README use `.env.local`. `db:migrate` fails on a fresh clone without `data/`; make it create the folder and drop the README workaround.
Acceptance: error text names `.env.local`; `npm run db:migrate` works on a clone with no `data/`; README step removed.
Blockers: none.

### V2 ADR-5 and spec amendments (`docs`)
Write ADR-5 (DB owns the Tracked Player list; JSON is a one-time import; web app requests changes through jobs). Amend v1 spec §5/§15, F01, F03, glossary if needed.
Acceptance: ADR-5 accepted; the amended docs no longer say "no UI for editing the list" or "file is the source of truth".
Blockers: none.

### V3 Schema and worker: DB-owned player list (`feat`)
Migration for the new job kinds and the admin flag; worker handles `add_player` / `remove_player` (resolve, register, Backfill; remove, 24 h undo, purge); one-time import of `tracked-players.json` when the DB has no players; stop file-watching afterwards.
Acceptance: existing installs import once and behave the same; unresolvable ID changes nothing and surfaces the warning; removal and undo match F03; unit tests for import, add, remove, undo.
Blockers: V2.

### V4 Tracked-player editor UI (`feat`)
Editor in the app: list, add (Riot ID + region), remove, undo within 24 h, set admin; shows job progress via the sync chip. Design and owner verdict (variant A, plus the header admin menu with hover) are in `docs/design/players-page-design.md`; follow it, do not re-open the variants.
Acceptance: add, remove, undo and admin change work from the UI with no file edit; invalid input is rejected with a message; the header avatar is the only nav entry to /players and is the admin menu per the design doc (hover and click, no title tooltip, follows the DB admin); e2e flow added (extends UF-1/UF-4).
Blockers: V3.

### V5 K/D with weapon column (`feat`)
Add the column to the Weapons tab from `kills.weapon_*` (kills and deaths by weapon). Define "deaths with weapon" as deaths where the victim's killer used that weapon, unless the spec says otherwise; confirm in the ticket.
Acceptance: column renders and matches hand-computed values on the fixtures; reverses M-8 in `artifact-inventory.md` and `ui-specifications.md`.
Blockers: none.

### V6 Maps tab detail (`feat`)
Per-map agent breakdown (agents used and win % there), per-map stats row (K/D, ADR, HS%, avg RR), recent Matches per map, squad vs solo win % per map. UI layout needs a `ui-architect` design first.
Acceptance: each element renders for a player with data and shows the standard empty state without; values match hand-computed fixture values; stats stay within the Mode/Act filter.
Blockers: none.

### V7 Robustness (`test`)
Investigate the one-off local UF-2 e2e failure on Windows and the unexplained `better-sqlite3` `node-gyp rebuild` seen once in CI; fix or document a cause.
Acceptance: a written finding on each in the issue; any fix lands with a test or CI evidence.
Blockers: none.

## Order

V1, V2, V5, V6, V7 can start in parallel. V3 after V2, V4 after V3. Release as v1.1.0 after a live smoke run (update `docs/smoke-test.md` for the editor).
