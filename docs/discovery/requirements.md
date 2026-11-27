# Requirements

Fragdex ("Valorant squad stats") is a private Valorant stats tracker for one friend group: tracker.gg, but only for a fixed list of friends. It keeps every Match of every Tracked Player permanently and adds group views public trackers lack. Source: `[SPEC §1–2]` (Claude Doc https://claude.ai/artifact/LY9miTouS2SpLhrRuxe3Jc), decisions recorded in `docs/architecture/adr/`. Terms: `docs/discovery/glossary.md`.

## Goals (v1)
1. Every Tracked Player has a tracker.gg-quality profile: rank and RR history, core stats, agents, maps, weapons, teammates.
2. Every Match has a full breakdown: scoreboard, round timeline with kill feed, economy.
3. The squad has bragging rights: Squad MVP, Awards per stat category, Records.
4. History keeps growing while the app runs, beyond what the API itself keeps.

## Users
| User | Does | Access |
| --- | --- | --- |
| Admin | Edits the Tracked Player list (config file), runs the app; featured first on Home | Their own PC |
| Tracked Player | Views profiles, Matches, the Squad page | Home network, no login |

## Functional requirements
Detailed specs per feature: `docs/implementation/feature-specifications/`.

| ID | Requirement | Feature |
| --- | --- | --- |
| FR-1 | The Admin manages Tracked Players by Riot ID in a config file; identity is the PUUID | F1 |
| FR-2 | New Matches and RR history are fetched automatically while the app runs; a new player's available history is fetched once | F2 |
| FR-3 | Removing a player hides them at once and purges their data after 24 h unless re-added | F3 |
| FR-4 | All stats are per Mode and per Act; Excluded Matches count nowhere; squad comparisons need 10+ Matches | F4 |
| FR-5 | Mode and Act are chosen once in the header and apply on every page; sync status is always visible | F5 |
| FR-6 | Home lists every Tracked Player with rank, form and today's result | F6 |
| FR-7 | Each player has a profile with Overview, Matches, Agents, Maps, Weapons and Teammates tabs | F7 |
| FR-8 | Each Match shows the squad's performance, both full scoreboards, every Round and the economy | F8 |
| FR-9 | The Squad page shows Squad MVP, Records and Awards | F9 |
| FR-10 | Agent, map, rank, weapon art and Act names come from valorant-api.com | F10 |

## Non-functional requirements
| ID | Requirement | Source |
| --- | --- | --- |
| NFR-1 | Runs on the Admin's PC; reachable on the home LAN only; no accounts or login | `[ADR-2]` |
| NFR-2 | Never exceeds HenrikDev's limit of 30 requests per minute | `docs/api/api-findings.md` |
| NFR-3 | Only players who agreed to be tracked are tracked, and the app stays a small private tracker, not a large analytics project (HenrikDev terms) | `[ADR-1]` |
| NFR-4 | Any page renders in under 1 s on the LAN with ~10 players and ~10,000 Matches | `[SPEC §1]` |
| NFR-5 | A new player's history arrives within ~20 min (≈ 25 Matches/min) | `[SPEC §1]` |
| NFR-6 | No data is lost if the API changes: raw Match JSON is kept | `[ADR-4]` |
| NFR-7 | Desktop-first, usable on a phone; dark-first theme | `[SPEC §4]` |

## Success criteria
- Profile stats for a Match equal the in-game scoreboard (ACS, Performance Score, K/D/A, ADR, HS%).
- A friend added to the config has their history within ~20 minutes.
- Pages render in under 1 s (NFR-4).

## Non-goals (v1)
- Public lookup of any Riot ID; live-match overlay or desktop app; internet hosting or login; global percentiles; Riot's official API (needs a production key and Riot Sign-On) `[SPEC §2]`.

## Open questions
Conflicts (C-n), unconfirmed assumptions (A-n) and missing requirements (M-n) are tracked in `docs/implementation/reviews/artifact-inventory.md`; decisions requested are in `docs/implementation/reviews/readiness-report.md`.
