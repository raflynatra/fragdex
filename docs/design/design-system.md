# Design system

Dark-first, data-dense stats UI with real game art. Everything here exists in code today: tokens in `src/app/globals.css`, fonts in `src/app/layout.tsx`, components in `src/components/ui/` (shadcn), and the shared atoms in `src/app/_prototype/home-chrome.tsx` on branch `prototype/ui-variants` (to be rebuilt in M7). Screens: `docs/design/prototype/`.

## Colour tokens (`globals.css`, dark only; `<html class="dark">`)
| Token | Value | Use |
| --- | --- | --- |
| `--background` | `#0a0e14` | Page |
| `--card` | `#111721` | Cards, tables |
| `--popover` | `#151c28` | Popovers, selects |
| `--secondary` / `--muted` | `#182030` | Bars' track, chips |
| `--accent` | `#1c2638` | Hover background |
| `--border` | `#212b3b` | Borders |
| `--foreground` | `#e6ebf2` | Text |
| `--muted-foreground` | `#8693a6` | Secondary text, labels |
| `--primary` | `#4fd1c5` | Brand teal: active tab underline, "you" markers, focus ring |
| `--win` | `#3ecf8e` | Win, positive RR, above-50% rates |
| `--loss` | `#f2706b` | Loss, negative RR, below-45% rates |
| `--draw` | `#a3aab6` | Draw |
| Amber (`amber-300/400`) | Tailwind | MVP, Awards, Records only |
| Rank colours | from valorant-api `competitivetiers[].color` | Rank names, RR bars |
| Agent gradients | from valorant-api `backgroundGradientColors` | Player and award cards |
Semantic win/loss colours are never used as the brand colour.

## Typography (`layout.tsx`)
| Role | Font | Use |
| --- | --- | --- |
| Display | Barlow Condensed 500/600/700 (`font-display`) | Headings (uppercase, wide tracking), big numbers 2xl–6xl |
| Body | Inter (`font-sans`) | Text, tables |
| Mono | JetBrains Mono (`font-mono`) | Scores, K/D/A, timestamps, sync chip |
Body sets `font-variant-numeric: tabular-nums`. Labels: 11 px uppercase, `tracking-wider`, muted.

## Shape and spacing
Radius base `0.5rem`; cards `rounded-xl`, hero cards `rounded-2xl`, pills `rounded-full`. Page width `max-w-7xl` with `px-4 sm:px-6`. Sections separated by `gap-8`.

## Components

Placement: single-page components are colocated beside their `page.tsx`; once a second page uses one, move it to `src/components/<feature>/`. shadcn primitives live in `src/components/ui/`.

| Component | Source | Notes |
| --- | --- | --- |
| Select, Popover, Tooltip, Avatar, Input, Button | shadcn/ui (Base UI) `src/components/ui/` | Triggers use `render` prop, not `asChild` |
| `RankEmblem` | prototype atom | valorant-api `largeIcon`, sizes 18–140 |
| `AgentIcon` | prototype atom | `displayIcon`, rounded |
| `ResultPips` | prototype atom | Last-N results: W tall green, L short red, D mid grey; older half faded |
| `RrSparkline` | prototype atom | Line + area, green if trending up else red, end dot |
| `RrProgress` | prototype atom | RR within tier, rank colour with glow |
| `ActProgressChart` | prototype atom | RR over the Act with dashed rank-boundary lines; becomes Recharts in M9 |
| `MatchRow` | prototype atom | Map art left, result stripe, agent, K/D/A, ACS/ADR/HS, MVP badge, teammates, RR change |
| `SectionHeading` | prototype atom | Display font uppercase + optional "action →" |
| Tab nav | prototype pattern | Links; active = foreground text + teal underline |

## Imagery
All art is hot-linked from `media.valorant-api.com` (allowed in `next.config.ts`): agent `displayIcon`, `bustPortrait`, `fullPortrait`; map `splash`, `listViewIcon`; rank `largeIcon`; weapon `killStreamIcon`. Portraits are masked with a left-to-right gradient and sit behind text with a dark overlay. Footer always carries Riot's "isn't endorsed by Riot Games" notice.
