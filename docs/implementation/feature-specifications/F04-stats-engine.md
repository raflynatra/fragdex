# F4 · Stats engine (shared by F6–F9)

> Source tags (`[G]`, `[ADR-n]`, `[SPEC §n]`, `[PROTO]`…) and assumption/missing ids (A-n, M-n, C-n) are defined in [../reviews/artifact-inventory.md](../reviews/artifact-inventory.md).


1. **Overview** — SQL query functions computing every stat per Mode and Act, at request time `[SPEC §6, §9]`.
2. **User stories** — As a player, my numbers match what I see in game. · As the squad, comparisons only include people with enough games.
3. **Functional requirements** — Formulas `[SPEC §9]`: ACS = score ÷ rounds played · ADR = damage dealt ÷ rounds played · HS% = hs ÷ (hs+body+legs) · K/D, KDA · Win% = W ÷ (W + L); draws (neither Team `won`) are left out and shown as D in records like 10W-8L-1D (A-1, decided 2026-11-27) · KAST, Traded = a teammate kills your killer ≤ 3 s after your death (A-2, decided 2026-11-27; Riot publishes no window, 3 s matches current trackers) · First Bloods/Deaths from `first_blood` and earliest kill · Clutches won from `CeremonyClutch` + `ceremony_player` `[DN]` · Clutches played from kill timeline · Multi-kills 3/4/5 per round · Buy type per player-Round by `loadout_value`: Eco < 1,500 · Half 1,500–3,899 · Full ≥ 3,900; Rounds 1 and 13 are Pistol (A-3, decided 2026-11-27) · Performance Score = Riot's `players[].performance.score` (0–500, game ≥ 13.06), averaged over Matches that have it; older Matches show "—" (decided 2026-11-27) · Squad Standing · Played Together via `party_id` `[G]` · Stack = exact Party set `[G]` · Head-to-Head = opposing Teams `[G]`.
4. **Business rules** — Never mix Modes `[G]` · Excluded Matches (Remake = ended by surrender, ≤ 3 real Rounds, no RR change; re-check against the first real Remake seen (A-4, decided 2026-11-27), custom **M-6**) count in nothing `[G]` · Squad Standing, Awards, leaderboard need ≥ 10 Matches in the Mode and Act `[SPEC §4, §9]` · rounds played excludes padded rounds `[DN]` · a trio Match counts for each pair's Played Together and for the trio's Stack only `[G]`.
5. **User interactions** — None directly; driven by Mode/Act filter (F5).
6. **UI states** — Player under 10 Matches: shown greyed with "n/10 to rank" `[PROTO:home-directory-D]`.
7. **API dependencies** — None (database only).
8. **Data models** — All derived tables.
9. **Validation** — Division by zero → show "–" (**PROPOSED**).
10. **Error handling** — Query errors surface as the shared empty state (M-5, `ui-specifications.md` States).
11. **Acceptance criteria** — For each fixture Match, a player's ACS/K/D/A/ADR/HS% equal values computed by hand from the raw JSON · the 1–6 surrender divides by 7 rounds, not 14 · a Stack trio adds 1 Match to each of its 3 pairs.
