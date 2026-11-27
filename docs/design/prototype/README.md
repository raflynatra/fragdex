# UI prototype

Screenshots of the **chosen** prototype variant of every page, captured 2026-11-27 at 1440 px wide from branch `prototype/ui-variants` (commit `6df95be`). All data is fake; numbers and names are not specs. Layout and behaviour specs: `docs/design/ui-specifications.md`.

| Screen | File | Variant in code |
| --- | --- | --- |
| Home — player directory | [01-home.png](01-home.png) | `home-directory-variants.tsx` → D |
| Profile — Overview | [02-profile-overview.png](02-profile-overview.png) | `profile-variants.tsx` → D |
| Profile — Matches | [03-profile-matches.png](03-profile-matches.png) | D, `?tab=matches` |
| Profile — Agents | [04-profile-agents.png](04-profile-agents.png) | D, `?tab=agents` |
| Profile — Maps | [05-profile-maps.png](05-profile-maps.png) | D, `?tab=maps` |
| Profile — Weapons | [06-profile-weapons.png](06-profile-weapons.png) | D, `?tab=weapons` |
| Profile — Teammates | [07-profile-teammates.png](07-profile-teammates.png) | D, `?tab=teammates` |
| Match — Scoreboard | [08-match-scoreboard.png](08-match-scoreboard.png) | `match-variants.tsx` → D |
| Match — Rounds | [09-match-rounds.png](09-match-rounds.png) | D, `?tab=rounds&round=14` |
| Match — Economy | [10-match-economy.png](10-match-economy.png) | D, `?tab=economy` |
| Squad — hall of fame | [11-squad.png](11-squad.png) | `squad-bragging-variants.tsx` → C |

## Known differences from the spec
- Profile tabs use `?tab=` in the prototype; the real app gives each tab its own path (`/p/[riotId]/[tab]`).
- The Weapons tab shows HS% and the kill feed shows a headshot marker; the API has no per-kill headshot data, so both are dropped (`docs/api/api-findings.md`).
- Match/Team MVP badges are computed from score in the prototype; the real app uses the API's `metadata.mvp` and `teams[].mvp`.
- "Matches" and "Agents" nav items are removed for v1 (C-5). The Compare / Head-to-Head buttons become one "Compare" button opening the new Compare page (F11, no prototype) (M-3).

## Rejected variants (kept on the branch for reference)
Home: me-first variants A–D (`home-variants.tsx`) and directory A–C · Profile: A hero+tabs, B sidebar, C mosaic · Match: A tabs, B one-page report, C squad recap · Squad: pair matrix, duo lists, network graph (`squad-variants.tsx`), bragging A award wall, B category leaderboards.

## Run the prototype
```
git switch prototype/ui-variants
npm install
npm run dev -- -p 3123
```
Open `/`, `/p/ana-4040`, `/m/a1`, `/squad`; flip variants with the yellow bar or ← →. Switch back with `git switch main` (main has no commits yet; your files are untracked and stay in place).
