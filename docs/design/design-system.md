# Design system

Fragdex is a dark-first, data-dense stats UI with real game art.
- **Tokens:** `src/app/globals.css`.
- **Fonts:** `src/app/layout.tsx`.
- **shadcn primitives:** `src/components/ui/`.
- **Shared atoms:** `src/components/atoms/`.
- **Layout components:** `src/components/layout/`.
- **Reference screens:** the revamp winners in `docs/design/prototype/` at 1440, 768 and 390 px.
- **Known gaps:** listed in `docs/design/prototype/design-review-2026-12-18.md`.

This file is the yardstick for the page revamp: every page follows it.

## Colour tokens (`globals.css`, dark only; `<html class="dark">`)

| Token | Value | Use |
| --- | --- | --- |
| `--background` | `#0a0e14` | Page |
| `--card` | `#111721` | Cards, tables |
| `--popover` | `#151c28` | Popovers, selects |
| `--secondary` / `--muted` | `#182030` | Bar tracks, chips, inactive toggles |
| `--accent` | `#1c2638` | Hover background |
| `--border` | `#212b3b` | Borders |
| `--foreground` | `#e6ebf2` | Text |
| `--muted-foreground` | `#8693a6` | Secondary text, labels, Member pills |
| `--primary` | `#4fd1c5` | Brand teal (see below) |
| `--win` | `#3ecf8e` | Win, positive RR, rates of 50% or more |
| `--loss` | `#f2706b` | Loss, negative RR, rates below 45% |
| `--destructive` | `#f2706b` (same as `--loss`) | Errors and destructive actions |
| `--draw` | `#a3aab6` | Draw |
| Amber (`amber-300/400`) | Tailwind | MVP, Award names, Record values |
| Slate (`slate-400/500`) | Tailwind | The enemy team on Match |
| Rank colours | valorant-api `competitivetiers[].color` | Rank names, RR bars |
| Agent gradients | valorant-api `backgroundGradientColors` | Player and Award cards |

### Colour rules

**Teal (`--primary`)** is the only brand colour. It marks:
- the active nav item and tab (with an underline);
- "you" (the YOU chip, a teal-tinted row, a teal name);
- the focus ring and primary buttons;
- an "on" toggle;
- your team on Match;
- the Owner role pill;
- "leads the stat" on Compare, explained by a legend line;
- neutral data bars (Squad vs solo on the Maps tab).

Teal never means win, and is never used for Award names.

**Green and red** (`--win` / `--loss`) mean outcome only:
- Victory or Defeat, W/L, round won or lost;
- positive or negative RR and deltas;
- rate colouring;
- win% bars.

They never mark team identity: on Match your team is teal and the enemy is slate, even on a loss.

**Errors and destructive actions** use `--destructive`, the same red as a loss:
- Remove, Delete Squad and Delete account buttons (bordered red text, filled red only inside the confirm step);
- the Danger zone heading;
- error banners and failed states (for example "This invite is no longer valid");
- the "Needs attention" banner and dot.

There is no separate warning colour: a warning that needs action is an error, and anything else is muted text.

**Amber** is only for the MVP (crown, Squad MVP), Award names and icons, and Record values. This applies on every page: Home highlights, Squad, Profile and the landing mock-ups.

**Role pills:** Owner is teal and Member is grey (`muted-foreground` on `secondary`).

**Rate colouring:** rates of 50% or more are green, rates below 45% are red, and anything between is neutral. Mute a rate (muted text plus an "n<5" marker) when it rests on fewer than 5 Matches.

## Typography (`layout.tsx`)

| Role | Font | Use |
| --- | --- | --- |
| Display | Barlow Condensed 500/600/700 (`font-display`) | Page and section headings, big numbers 2xl–6xl |
| Body | Inter (`font-sans`) | Text, tables, names |
| Mono | JetBrains Mono (`font-mono`) | Scores, K/D/A, timestamps, sync chip |

The body sets `font-variant-numeric: tabular-nums`.

- **Page titles and section headings:** display font, **uppercase**, wide tracking. Use one `SectionHeading` everywhere (display uppercase, plus an optional "action →"). Don't mix in small sans or sentence-case section titles.
- **Labels, stat captions and table headers:** 11 px, uppercase, `tracking-wider`, muted. This applies to every table and every stat card.
- **Names keep their own case:**
  - Player names (Riot ID): Inter semibold, with the `#tag` muted.
  - Squad names: as the Owner typed them.
  - Names are never uppercased, including on the Squad picker and invite screens.
  - The display font is only for the Profile hero name.
- **Numbers:** K/D/A, scores and timestamps are mono and `whitespace-nowrap`; they never wrap mid-value.

## Shape and spacing

- **Radius:** base `0.5rem`. Cards are `rounded-xl`, the floating cards on public pages are `rounded-2xl`, and pills are `rounded-full`.
- **Exception:** the Profile hero is a full-width compact band with no radius. From xl it is 48 px taller and shows the main agent zoomed in to the head and upper body (#253).
- **Width:** every in-app page is `max-w-7xl` with `px-4 sm:px-6`, including Squad, Account and the landing sections. Narrower content goes inside that width; it doesn't replace it.
- **Spacing:** sections are separated by `gap-8`.

## App shell (shell A)

The shell is a two-tier top bar.
- **Row 1:** brand, Squad switcher, player search, sync chip and avatar menu. Player search lists the Squad's Tracked Players with their pictures; Enter opens the first match, and Mode and Act are kept (#255).
- **Row 2:** nav (Home, Squad, Compare), with Mode and Act on the right with visible labels.
- **Below md:** Mode and Act move to their own row.
- **Account and Admin:** these pages are outside a Squad. They hide Mode and Act and show a single nav item, but keep the Squad switcher.
- **Footer:** always carries Riot's "isn't endorsed by Riot Games" notice.

## Tables (pattern B, #192)

Every data table uses one pattern.
- **At lg (1024 px) and up:** plain rows with every column and no expand control. Don't use an inert `<details>`.
- **Below lg:** each row shows 2–4 priority columns. A chevron expands the rest as a labelled list inside the row. Nothing scrolls sideways.
- **Headers:** 11 px uppercase muted, with numbers right-aligned and mono.
- **Rows:** names truncate with an ellipsis, and the full name is available, for example via `title`.
- **Empty column:** when a column is empty for every row (Head-to-Head), hide it and show one muted note under the table, in a dashed-border box. The column returns once any row has data.
- **Sample size:** win% under 5 Matches is muted with "n<5". A player under 10 Matches in the Mode and Act is greyed out and can't lead a stat (Squad Standing, Awards, Compare).
- **Filters:** use the shadcn `Select`, never a native `<select>`.
- **No bars beside numbers** in the Agents, Weapons and Teammates tables (#249).
- **Pagination:** 20 rows per page with Newer and Older links and a range label.

## Responsive and overflow

- Design at 1440, 768 and 390 px. There is never any horizontal page overflow.
- Content that must scroll sideways inside a card (a chart, a chip row, a swipe row) shows a right-edge fade as the scroll cue, and snaps where it is a row of cards. Use one cue everywhere.
- Touch targets are at least 44 px below md.
- **A Tracked Player's small picture** is their in-game player card, falling back to their main agent: Home roster, Squad, Compare, Teammates, Plays with, Settings (#247) and player search, and the round picture in the Profile hero (#249). Where the agent is the information (Match rows, scoreboards, Rounds, Agents), and in the hero's large art, it stays the agent.
- Decorative art (portraits, splashes) dims or hides on mobile. Entity art (agent icons, rank emblems, map thumbnails) stays.

## Components

**Placement:**
- A single-page component lives next to its `page.tsx`.
- Once a second page uses it, move it to `src/components/<feature>/`.
- shadcn primitives live in `src/components/ui/`; shared atoms in `src/components/atoms/`.

| Component | Notes |
| --- | --- |
| Select, Popover, Tooltip, Avatar, Input, Button | shadcn/ui (Base UI). Triggers use the `render` prop, not `asChild` |
| `RankEmblem` | valorant-api `largeIcon`, sizes 18–140. The rank name beside it is in the tier colour |
| `AgentIcon` | `displayIcon`, rounded. An unknown agent or weapon shows a generic glyph, never an empty box |
| `ResultPips` | Last-N results: W tall green, L short red, D mid grey; the older half faded |
| `RrProgress` | RR within the tier, in the rank colour with a glow |
| Sparkline | Per-stat trend line in neutral or teal. Green or red only when it shows a real up or down RR trend |
| `MatchRow` | Map art on the left, result stripe, agent, K/D/A, ACS/ADR/HS, MVP badge, teammates, RR change. The same anatomy everywhere a Match is listed (Overview and the Matches tab) |
| `SectionHeading` | Display uppercase plus an optional "action →" |
| Tab nav (`src/components/layout/tab-nav.tsx`) | Links; active is foreground text with a teal underline. One shared component for Profile, Settings and Admin: optional count and red attention dot, `ScrollCue` and 44 px links below md, active tab scrolled into view |
| Pill | `rounded-full`, 11 px. Role: Owner teal, Member grey. Status: a dot plus text |
| Toggle | Teal when on, `secondary` when off |
| Disabled button | 50% opacity with a reason next to it or in a tooltip. Never just grey text that looks like a link |
| Empty and loading states | Shared `StateBox` (`src/components/layout/state-box.tsx`) for empty and error states, and skeleton rows for loading |

## Public pages (signed-out landing, sign-in, Squad picker, invite)

- **Landing (`/` when signed out):** a full product page. It has a sticky nav, a hero headline in display uppercase with one teal word, a primary sign-in call to action, product shots in browser-frame chrome using labelled sample data, How it works, FAQ, a final sign-in band and the footer. It never shows real user data.
- **Sign-in, Squad picker and invite:** the landing's backdrop (a teal radial glow, masked agent portraits, a dark overlay; a faded map splash on invite screens) with one centred, blurred `rounded-2xl` card. The title is in display uppercase.
- **Mobile:** the portraits hide or dim.
- **Invite:** a signed-out visitor sees only the Squad name.

## Imagery

All art is hot-linked from `media.valorant-api.com`, which is allowed in `next.config.ts`:
- agents: `displayIcon`, `bustPortrait`, `fullPortrait`;
- maps: `splash`, `listViewIcon`;
- ranks: `largeIcon`;
- weapons: `killStreamIcon`.

Wherever the app shows a game entity (agent, map, rank or weapon), it shows its art. Portraits are masked with a gradient and sit behind text under a dark overlay.
