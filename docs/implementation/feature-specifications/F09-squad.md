# F9 · Squad — hall of fame (`/squad`)

> Source tags (`[G]`, `[ADR-n]`, `[SPEC §n]`, `[PROTO]`…) and assumption/missing ids (A-n, M-n, C-n) are defined in [../reviews/artifact-inventory.md](../reviews/artifact-inventory.md).


1. **Overview** — Bragging rights: Squad MVP, Records, Awards `[SPEC §4, §9]` `[PROTO:squad-bragging-C]`.
2. **User stories** — As the squad, we see who leads each category this Act and the best single performances.
3. **Functional requirements** — Trophy cabinet (revamp #212, winner C): one card per player who holds an Award or Record or has a 2nd/3rd placement; Squad MVP card first (3/2/1 points per Award placement, **A-8**); each card shows Awards held with values, Records each linking to its Match, and a muted 2nd/3rd placements line (owner decision 2026-12-20, replaces the Awards table's "who is chasing" and the hero's #2 and #3); Records-only players under 10 Matches greyed and last; 9 Award categories (A-8, kept 2026-11-27) `[SPEC §9]`:

   | Award | Category |
   | --- | --- |
   | Top Fragger | ACS |
   | Sharpshooter | HS% |
   | Damage Dealer | ADR |
   | Opener | First Bloods per Match |
   | Clutch Master | Clutches won |
   | Team Player | KAST |
   | Winner | Win% |
   | Climber | RR gained this Act (tracked RR only, C-7) |
   | Grinder | Matches played |

   Records (all-time, each with its Match) `[SPEC §9]`: most kills in a Match · highest ACS in a Match · best day by net RR (since tracking began, C-7) · longest win streak · most First Bloods in a Match · biggest Clutch (1vX).
4. **Business rules** — Only ranked players compete `[SPEC §9]` · Records are all-time `[SPEC §9]`; "Best day" and Climber are computed only over Matches with RR data and labelled "since tracking began" (C-7, decided 2026-11-27) · Biggest Clutch requires clutch size (1vX) from the kill timeline (**PROPOSED** derivation).
5. **User interactions** — Click holder → profile; click Record → Match.
6. **UI states** — Fewer than 3 ranked players / no Awards yet: shared empty state (M-5, `ui-specifications.md` States). Ties: tied players share the Award and all show as holders (Q1 decided).
7. **API dependencies** — `getAwards`, `getRecords`.
8. **Data models** — Derived tables, `mmr_history`.
9. **Validation** — n/a.
10. **Error handling** — As F5.
11. **Acceptance criteria** — Award holders equal the top of each category's ranking for the filter · Records link to real Match ids.
