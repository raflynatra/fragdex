# UI prototype: page revamp winners

These screenshots show the **chosen** variant of every page from the revamp prototype pass (#189), captured 2026-12-18 at 1440, 768 and 390 px.
- Pages were captured on real local DB data, except the landing mock-ups and rows tagged "sample".
- Numbers and names are not specs. The layout and the owner decisions below are.
- These screenshots replace the November `prototype/ui-variants` set.

Read with:
- `docs/design/design-system.md` (style rules);
- [design-review-2026-12-18.md](design-review-2026-12-18.md) (where the winners deviate from it);
- `docs/implementation/reviews/ui-audit-2026-12-16.md` (the audit that drove the pass).

Ignore the dev-only chrome in the screenshots:
- the yellow variant bar;
- the black "N" badge;
- the page/state link strip on 19–27.

## Winners

Every screen has `-1440.png`, `-768.png` and `-390.png`.

| Screen | Files | Branch @ commit | Variant |
| --- | --- | --- | --- |
| App shell | `00-shell` | `prototype/200-harness-shell` @ `f9fe612` | A · Two-tier top bar |
| Squad Home | `01-squad-home` | `prototype/190-squad-home` @ `c977212` | A · Roster board |
| Profile hero + Overview | `02-profile-overview` | `prototype/191-profile-overview` @ `b130aea` | A · Compact band |
| Profile tabs (table pattern) | `03-profile-matches` … `07-profile-teammates` | `prototype/192-profile-tabs` @ `70a6823` | B · Priority columns + expand, no expand at lg |
| Match | `08-match-scoreboard`, `09-match-rounds`, `10-match-economy` | `prototype/193-match` @ `911be0e` | A · Tidy tabs |
| Squad | `11-squad` | `prototype/194-squad` @ `661b64a` | C · Trophy cabinet |
| Compare | `12-compare` | `prototype/195-compare` @ `1657663` | A · Grouped table |
| Settings | `13-settings-players` … `16-settings-squad` | `prototype/196-settings` @ `beb831c` | B · Tabs |
| Account | `17-account` | `prototype/197-account` @ `27ec697` | C · Squad master-detail |
| Admin | `18-admin` | `prototype/198-admin` @ `4b7dfc1` | B · Tabs |
| Landing (signed-out `/`) | `19-landing` | `prototype/199-public-pages` @ `5ce3e8a` | A · Bold hero with valorant-api art (`?page=welcome&v=a`) |
| Sign-in, Squad picker, invite | `20-sign-in-default` … `27-invite-invalid` | same | D · Matches landing A |

The out-of-Squad screens:
- `20` sign-in
- `21` sign-in from an Invite Link
- `22` sign-in error
- `23` picker with several Squads
- `24` picker with no Squads
- `25` picker for a Creator
- `26` invite (signed in, joining)
- `27` invalid invite

## Owner decisions from the pass

These are binding for the revamp spec. Sources are #189 and the comments on #190–#200.

**Table pattern** (#192)
- Below lg (1024 px), tables show 2–4 priority columns and expand for the rest.
- At lg and up, every column shows as a plain row with no expand control.
- Production renders plain rows at lg, not an inert `<details>`.

**Head-to-Head** (#192, #195)
- When no row has data, hide the column and show one explanatory note.
- The column returns once any Head-to-Head Match exists.
- The empty column is not a data bug: no two Tracked Players have met on opposing teams.

**Compare threshold** (#195): a player under **10** Matches (spec rule 5) is greyed and can't lead a stat. The prototype's 30 is wrong.

**Settings tabs** (#196, built in #214): production uses the shared underline tab nav from `design-system.md` at every width, not the prototype's pill tabs and lg rail. The active tab is a `?tab=players|members|api-key|squad` link. The API Key banner and a new Squad open `?tab=api-key`.

**Account** (#197, built in #215; Linked Player changed in #239): the Linked Player is read-only text, not the prototype's radio tiles. A Member without one is told to ask the Owner, and the Owner gets a link to Settings → Members, where each person's row has a shadcn `Select`. The Squad picker is a `nav` of `aria-pressed` buttons (chips under the shared fade cue below md, a list at md and up). An Owner's Leave and Delete account are disabled up front with the reason shown; the server still enforces it. Leave uses the shared destructive style from `src/components/atoms/destructive-style.ts`, as do Delete account and the Settings removals. The page is `max-w-7xl`, wider than the prototype capture.

**Admin scope** (#198, extends #161)
- Admin gains a read-only Squads tab, API Key status and sync health. There is no quota view.
- Revoking a Creator asks for confirmation.
- "Needs attention" (owner rule, spec #206, built in #217): a Squad is flagged when its API Key is invalid or missing, or when a job attributed to it (by the job's Squad or the Squad whose key it used) failed in the last 24 h. "Checking" never flags. Unattributed failures flag only the Sync health tab. The banner lists every flagged item, and each tab holding one gets a red dot.
- The Sync health tab count is the number of jobs created in the last 24 h that failed. Recent jobs shows the newest 20 across all Squads.

**Signed-out `/` is a product landing page** (#199, extends #161 story 3). Every other URL still sends signed-out visitors to sign-in and back.

**Invite** (#199): a signed-out visitor sees **only the Squad name** ("Sign in to join <Squad>"). Otherwise the #161 rules stand:
- a signed-in visitor is joined automatically;
- a Member goes straight to Home;
- "invalid" covers revoked or unknown links only.

**Style rules** (#189, from the design review)
- Error and destructive states use `--loss` red.
- On Match, your team is teal and the enemy is slate. Green and red are only for the result and round outcomes.
- Award names and Record values are amber everywhere.
- Page and section headings are uppercase. Player and Squad names keep their own case.
- Role pills: Owner teal, Member grey.

## Known differences from the spec

- Every deviation from `design-system.md` and the decisions above is listed in [design-review-2026-12-18.md](design-review-2026-12-18.md). They are fixed in production code, not in the prototypes (#189). The most visible:
  - Compare still says 30 Matches;
  - Squad Award names are teal;
  - Match teams are green and red;
  - the Profile sparklines are red;
  - the scoreboard and Economy chart are cut off at 390 px.
- The `00-shell` body and the Profile tab hero are placeholders, not page designs.
- The A variant of the invite screens has a "Join" button, which contradicts #161 story 27. Variant D, the winner, follows the spec.
- The streak start date (only the end Match is stored) and Biggest Clutch (no data yet) are not shown on Squad.
- The `1440` Match scoreboard shows empty agent circles. It looks like an image-load race in the capture, because 768 and 390 render the icons.

## Rejected variants

The rejected variants stay on their branches.

| Page | Rejected |
| --- | --- |
| Shell | B · Sidebar, C · Slim bar + bottom tabs |
| Squad Home | B · Uniform cards, C · Activity first |
| Profile hero | B · Standing board, C · Summary first |
| Table pattern | A · Scroll + sticky first column, C · Table, cards on mobile |
| Match | B · Mobile-first versus, C · One-page report |
| Squad | A · Medal table, B · Awards ledger |
| Compare | B · Player cards + bars, C · Baseline + deltas |
| Settings | A · One page, C · Overview + rail |
| Account | A · Stacked sections, B · Squads table + side panel |
| Admin | A · One page stacked, C · User master-detail |
| Landing | B · Alternating rows, C · Bento grid |
| Sign-in / picker / invite | A · Centred card, B · Split panel, C · Editorial |

The November pass (`prototype/ui-variants` @ `6df95be`) is kept for history only.

## Run a prototype

The prototypes are dev-only routes under `/prototype`. Each one has an index page and a variant switcher: the yellow bar, or ← →.

```
git worktree add ../fragdex-wt/proto prototype/<branch>
# junction node_modules from the main checkout and copy .env.local, then:
cd ../fragdex-wt/proto
TURBOPACK_ROOT=D:/Personal/Apps npx next dev -p 3200
```

Open `http://localhost:3200/prototype`. `TURBOPACK_ROOT` is needed because `node_modules` is a junction. When you're done:
1. Remove the junction with `rmdir`, never a recursive delete.
2. Remove any junction under `.next/dev/node_modules` the same way.
3. Run `git worktree remove`.
