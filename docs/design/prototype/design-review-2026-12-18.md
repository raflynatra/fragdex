# Design review: revamp prototype winners (2026-12-18)

The `design-reviewer` agent reviewed the screenshots in this folder against `docs/design/design-system.md`, the UI audit, and the owner decisions on #189–#200.
- Coverage: every 1440 and 390 shot, plus spot-checks at 768.
- The review used screenshots only, so there is no pixel-level verification.
- Dev chrome (the variant bar, the "N" badge, the state strip) was ignored.
- The `00` shell body and the Profile tab hero are placeholders and were not reviewed as designs.
- Severity: **H** high, **M** medium, **L** low.

## Resolved style decisions (owner, #189)

| Question | Decision |
| --- | --- |
| Error and destructive colour (the guide had no rule) | `--loss` red |
| Team colour on Match (green YOUR TEAM, red ENEMY) | Your team teal, enemy slate; green and red only for the result and round outcomes |
| Award colour (amber on Home and landing, teal on Squad) | Award names and Record values amber everywhere |
| Title and name case | Page and section headings uppercase; player and Squad names keep their own case |
| Role pills (Member teal in some places, grey in others) | Owner teal, Member grey |

## Findings per screen

### 00 Shell (A), 01 Squad Home
- OK:
  - Shell A is consistent on every screen. Admin and Account hide Mode/Act and show a single nav item.
  - Real art is used throughout, along with the Last-10 pips, the YOU chip and match stripes.
  - Pattern B at 390.
- [M][1440,390] The Highlight cards are amber. This is correct under the Awards decision.
- [M][390] The Highlight cards swipe sideways and the second card is cut off with no scroll cue. Add a fade or snap, or stack them.
- [L][1440] The Win% column is neutral. Apply the guide's rate colouring (≥50% green, <45% red) as on Profile.
- [M][1440] The placeholder table in `00` has sentence-case headers. The real Home must use the shared header style.

### 02 Profile overview
- [H][1440,390] All six stat sparklines are red noise, because they are per-Match series with no trend. Use a neutral or teal line, or a real trend direction.
- [M] Stat labels are sentence case at 12–13 px. The guide says labels are 11 px uppercase, tracking-wider and muted.
- [M] Section headings mix three styles on one page: "RECENT MATCHES" in display, "ACT PROGRESS", "TOP MAPS" and "PLAYS WITH" in small sans, and "Top agents" in sentence case. Use one SectionHeading.
- [M] Rank names (e.g. "PLATINUM 3") are white. The guide says rank names use the valorant-api tier colour. The same applies to the Home rank column.
- [M] The compact band hero is full-bleed with no radius, but the guide says `rounded-2xl` hero cards. The guide is stale here; see Guide gaps.

### 03 Profile › Matches
- [M][all widths] K/D/A wraps onto three lines ("14 / 18 / 10"). Use `whitespace-nowrap` and give the column room.
- [M] Rows have no map art and no result stripe, unlike the Overview MatchRow. The same element looks different on two pages.
- [M] The filters are native `<select>`s with Apply. Use the shadcn Select, as for Mode and Act.
- OK: plain rows with no expand at lg; priority columns below lg; mono numbers; W/L and RR colouring.

### 04 Agents, 05 Maps, 06 Weapons, 07 Teammates
- [M] Weapons: the "Unknown weapon" row has an empty icon box. Use a generic glyph or hide the cell.
- [M][390] Teammates: "KhongGuan#9880" overlaps the Together number. Truncate the name or fix the column width.
- [L] Bars are teal on Agents and Weapons but green/red on Teammates.
- [L] Stacks lists single-player rows. This is a data question.
- [L] The Head-to-Head note is plain text here but a dashed box on Compare. Pick one.

### 08 Match Scoreboard
- [H][1440] The agent avatars are empty circles, and one card has a broken image. 768 and 390 render them, so this is probably a capture race. Verify in implementation.
- [H][390] The YOUR TEAM table is clipped at the right edge with no cue, and the enemy table shows different columns. Show the same columns for both teams and make overflow visible (audit Match, H).
- [M] Teams are green and red. They should be teal and slate (decision).
- [M][1440] There is no map art in the Scoreboard header at 1440, though Rounds, Economy and the narrower widths have it.
- OK: mono stats, teal "you" rows, amber MVP crown.

### 09 Rounds, 10 Economy
- [H][390] The Economy chart is cut off at round 11 with no scroll container or cue.
- [M][1440] The chart uses only about 40% of the card width.
- [M] Rounds team headings are green and red. They should be teal and slate.
- [L][390] Kill-feed names truncate with no way to see the full name.
- OK: the Economy chart's teal/slate teams, the display heading, the Spike legend.

### 11 Squad (trophy cabinet)
- [H] Award names and icons are teal. They should be amber (decision).
- [M][1440] The page is about 976 px wide, not `max-w-7xl`.
- [M] Records have no label. They are mixed into the cards as small bold text.
- [L] "1 pts" should be "1 pt". Nothing explains what the "Points rule" icon does.

### 12 Compare
- [H] The legend says "under 30 Matches are thin", against the owner decision of 10. A 26-Match player is wrongly marked thin.
- [H][390] Row labels overlap the values. Four player columns are crammed into the width.
- [M] Row label case changes with width: sentence case at 1440 and 768, uppercase at 390.
- [M] Teal marks "leads the stat", which collides with the teal "you" marker. Document it or change it (see Guide gaps).
- [M] The "Stat" header is sentence case but the Together headers are uppercase.
- OK: Head-to-Head hidden with a note, and pattern B for Together.

### 13–16 Settings
- [M] Player names use the display font with a muted tag, while other pages use Inter semibold.
- [M][390] The invite URL input is truncated to "https://fra". Stack the input above the buttons.
- [M] Member pills are teal. They should be grey (decision).
- [L] The API Key and Members tabs leave about 60% of the page empty. The tab pills wrap onto two rows at 390.
- OK: 44 px touch targets, pattern B with plain rows at lg, and the bordered red Remove.

### 17 Account
- [M][390] The Squad chip row is cut off with no scroll cue.
- [M] Three heading styles on one page: ACCOUNT, "Your Squads (3)" and "Which Tracked Player are you?".
- [M][1440] The page is about 976 px wide, not `max-w-7xl`.
- [L] The disabled "Delete account" looks the same as the disabled "Leave" link.

### 18 Admin
- OK: honours #198, with tabs and the expanded scope. The Revoke confirm was not captured.
- [M][390] Names and emails are truncated, and the "(sample)" suffix takes up the name space.
- [L] User names use the display font. Users other than the Operator have no avatars.

### 19 Landing
- OK: honours the pick, with uppercase Barlow, the teal highlight word, FAQ, CTA and footer.
- [M][390] The product-shot mock-ups shrink into tiny cropped frames. With the portraits hidden, the hero is flat.
- [M][1440] Content widths vary between sections. The page is about 1100 px wide rather than `max-w-7xl`.

### 20–27 Sign-in, Squad picker, invite (D)
- OK:
  - consistent with landing A;
  - the signed-out invite (21) shows the Squad name only.
- [M] Squad names are uppercase here but mixed case elsewhere. They should keep their own case (decision).
- [L] 26 (signed in, joining) shows the Owner, counts and Riot IDs. This is allowed, because only the signed-out view is restricted.
- [L] 25: the disabled Create Squad button has low contrast.

## Cross-page inconsistencies

1. **Table headers:** uppercase 11 px on most tables, but sentence case on the Home placeholder and Compare "Stat".
2. **Section headings:** four different styles. Use one SectionHeading.
3. **Player names:** Inter bold in some places, the display font with a muted tag in others, and uppercase on the picker.
4. **Squad names:** uppercase on the picker and invite, mixed case elsewhere.
5. **Page width:** `max-w-7xl` on most pages, about 976 px on Squad and Account, about 1100 px on the landing.
6. **Page titles:** uppercase vs mixed case.
7. **Award colour:** amber vs teal.
8. **Role pills:** inconsistent.
9. **MatchRow anatomy:** Overview vs the Matches tab.
10. **Team colour:** green/red on the Scoreboard and Rounds vs teal/slate on Economy.
11. **Bars:** teal vs green/red.
12. **Filters:** native selects vs shadcn Select.
13. **Head-to-Head note:** plain text vs a dashed box.
14. **Destructive actions:** each one is styled differently.
15. **Mobile overflow:** no shared cue. Only the Profile tabs have a fade.

## Guide gaps and stale content (for the design-system update)

**Missing rules**
- error and destructive colour, plus a warning style for "Needs attention";
- the table pattern (#192): header style, mono numbers, n<5 muting, the 10-Match threshold;
- shell A;
- landing and public pages: glow, masked portraits, blurred `rounded-2xl` card, art hidden on mobile;
- a responsive and overflow rule;
- teal as "leads the stat" and on data bars;
- role and status pills, the toggle, the disabled button, empty, loading and skeleton states.

**Stale content**
- the references to `src/app/_prototype/home-chrome.tsx` and the November screenshots;
- "hero cards `rounded-2xl`" versus the compact band;
- MatchRow as written is not used on the Matches tab;
- the ResultPips description.

**Not captured, so not reviewable:**
- hover, focus and active states;
- the API Key none, checking and invalid states;
- the Revoke and Delete account confirms;
- loading and empty states;
- most 768 shots.

## Prioritised fixes (for the revamp spec)

1. Compare: use the 10-Match threshold, and fix the label overlap at 390.
2. Squad: amber Awards, `max-w-7xl`, a Records label.
3. Apply the resolved colour decisions: errors in `--loss`, teams in teal/slate, Awards in amber, roles in teal/grey.
4. Mobile overflow: the Scoreboard, the Economy chart, the Account chips and the Home highlights, with one shared overflow cue.
5. Overview: neutral sparklines, 11 px uppercase labels, one SectionHeading, tier-coloured rank names.
6. Matches tab: no K/D/A wrap, the MatchRow anatomy, shadcn Select.
7. Teammates name overlap at 390, the Unknown weapon icon, the Settings invite input at 390.
8. Normalise names, table headers, page titles and page widths.
9. Update `design-system.md` with the gaps above.
