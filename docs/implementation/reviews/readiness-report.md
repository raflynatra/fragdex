# Implementation readiness report

Verdict (re-rated 2026-11-27 after all 16 decisions were answered): nothing is **BLOCKED**, and everything from M0 through M4 and M6 is **READY**. Four small items are still open, each confined to a single task (listed below), and none of them blocks starting at M0. Scope grew by S-1 (Performance Score) and S-2 (Compare page, F11). No implementation has started.

## Features

| Feature | Status | Open items (see `docs/implementation/reviews/artifact-inventory.md`) |
| --- | --- | --- |
| F1 Tracked Player list | **READY** | — |
| F2 Sync and Backfill | **READY** | M-10 history depth only affects expectations |
| F3 Removal lifecycle | **READY** | — |
| F4 Stats engine | NEEDS CLARIFICATION | M-6 custom-game queue id (T3.8 only) |
| F5 App shell | NEEDS CLARIFICATION | M-9 Mode select options and labels (T7.2 only) |
| F6 Home | **READY** | — |
| F7 Profile | **READY** | — |
| F8 Match | NEEDS CLARIFICATION | M-6 timer-expiry Round result value (icon only, T10.3) |
| F9 Squad | NEEDS CLARIFICATION | Award tie rule (T5.9) |
| F10 Content cache | **READY** | — |
| F11 Compare (new, S-2) | **READY** | No prototype; layout in `ui-specifications.md` |
| Empty / loading / error states | **READY** | Shared pattern in `ui-specifications.md` |

## Modules

| Module | Status | Gate |
| --- | --- | --- |
| M0 Base cleanup | **READY** | Includes T0.5 `package.json` rename to `fragdex` |
| M1 DB schema | **READY** | Confirm `better-sqlite3` installs (R-4) first; includes `performance_score` |
| M2 HenrikDev client | **READY** | — |
| M3 normalize | **READY** | `is_custom` waits on M-6 (T3.8 only) |
| M4 Content cache | **READY** | — |
| M5 Stats queries | NEEDS CLARIFICATION | Award tie rule (T5.9) |
| M6 Worker | **READY** | — |
| M7 App shell | NEEDS CLARIFICATION | M-9 Mode list (T7.2) |
| M8–M11b Pages | **READY** | T10.3 timer-expiry icon waits on M-6 |
| M12 E2E | Follows pages | — |

## Still open (not among the 16)
- **M-6**: the custom-game queue id and the Round result value when the timer runs out. The fixtures show neither, so record one real Match of each.
- **M-9**: which Modes the Mode select lists, and their labels.
- **Award tie rule** (F09): who holds an Award when two players tie.
- **M-10**: how far back Backfill can go. This only affects expectations; we'll learn it on the first Backfill.

## Decisions (all answered 2026-11-27)

| # | Question | Answer | Blocks |
| --- | --- | --- | --- |
| 1 | C-1: product name — "Squad Tracker" or "Valorant Tracker"? | ✅ Fragdex, tagline "Valorant squad stats", 2026-11-27 | — |
| 2 | M-1: approve `tracked-players.json` format with `region` per player | ✅ Approved 2026-11-27 | — |
| 3 | C-6: derive stats only for 2-Team Matches; store other Modes raw | ✅ Yes, 2026-11-27 | — |
| 4 | A-1: draws in Win% — count as not won, or leave out? | ✅ Left out: W ÷ (W+L), 2026-11-27 (answer the `[SPEC]` comment) | — |
| 5 | A-2: KAST trade window | ✅ 3 s, 2026-11-27 | — |
| 6 | A-3: buy-type thresholds 1,500 / 3,900 per player | ✅ Approved, 2026-11-27 | — |
| 7 | A-4: Remake = surrender with ≤ 3 real Rounds and no RR change | ✅ Approved until a real Remake is seen, 2026-11-27 | — |
| 8 | M-2: time zone for "Today" and day grouping | ✅ Admin PC local zone, 2026-11-27 | — |
| 9 | C-5: "Matches" and "Agents" nav items | ✅ Removed for v1, 2026-11-27 | — |
| 10 | M-3: Compare / Head-to-Head buttons | ✅ One button → new Compare page F11, 2026-11-27 | — |
| 11 | M-4: search | ✅ Dropped for v1, 2026-11-27 | — |
| 12 | M-7: rank shown for a past Act | ✅ Peak in that Act, 2026-11-27 | — |
| 13 | M-8: "K/D with weapon" | ✅ Column dropped, 2026-11-27 | — |
| 14 | C-7: RR-based Records/Awards | ✅ Tracked RR only, labelled "since tracking began", 2026-11-27 | — |
| 15 | M-5: empty/error states | ✅ One shared pattern, plain tone, 2026-11-27 | — |
| 16 | A-5, A-6, A-7, A-8 | ✅ Kept as specified, 2026-11-27 | — |

## What can start now (on approval)
M0 → M1 ∥ M2 → M3 ∥ M4 → M5 → M6, then M7 → M8–M11b → M12. Only tasks T3.8 (`is_custom`), T5.9 (ties), T7.2 (Mode list) and T10.3 (timer icon) wait on the four open items.
