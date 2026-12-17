> **Superseded in part by #165 (2026-12-17, ADR-007).** The editor no longer lives at `/players`: it is the Players section of the Owner-only Squad Settings page (`/s/[squadSlug]/settings`), reached from "Settings" in the account menu. There is no Admin any more. "Make admin", the Admin pill and ring, the admin guard and the "Manage players" link are gone. Each Squad has one Owner, and Home features the viewer's Linked Player. Removal works per Squad: the 24 h purge starts only when no Squad tracks the player. The list layout, row states, add form, progress and accessibility rules below still apply.

# `/players` page design brief (issue #141)

Source: ui-architect brief, 2026-12-08. Follow the code's tokens and components, not the older wording in design-system.md (code uses `rounded-lg`, page padding `p-6`).

## Owner decisions taken (recommendations, veto if wrong)
1. Nav: **no Players nav item and no other links to `/players`** (owner, 2026-12-10). Nav stays Home · Squad; `/players` is reached only through the header Admin avatar menu ("Manage players"). Supersedes the earlier recommendation of a third nav item and of contextual links.
2. Remove confirm: a Popover anchored to the Remove button (`src/components/ui/popover.tsx`).
3. Backfill progress: show `Backfilling n%` only if the worker gives a total; otherwise `Backfilling · N saved` (same string as the header chip, `describeProgress` in `src/lib/sync-chip.ts`) with an indeterminate pulsing bar. Never invent a percentage.
4. Removing the only remaining player is blocked (same guard popover as the admin guard).

## What the rough prototype got wrong
Sat inside Home and pushed content down; raw `<select>` and radios; bare table headers; plain coloured text for status; loud filled-red Remove on every row; no muted `#Tag`, no real avatar; empty state was a table cell; error was a bare red line; heading was an h2 in a form row.

## Page
Route `src/app/players/page.tsx`. Same shell as Home/Squad:
```
<div className="p-6">
  <h1 className="font-display text-2xl font-semibold uppercase tracking-wider">Players</h1>
  <p className="mb-4 text-sm text-muted-foreground">6 Tracked Players · 1 backfilling</p>  // drop "· n backfilling" at 0
  <div className="space-y-6 lg:grid lg:grid-cols-[20rem_1fr] lg:items-start lg:gap-6 lg:space-y-0">
    <section aria-labelledby="add-heading">form card</section>
    <section aria-labelledby="list-heading">list panel</section>
  </div>
</div>
```
Section h2: `font-display text-lg font-semibold uppercase tracking-wider`. Cards: `rounded-lg border border-border bg-card`. Form card `lg:sticky lg:top-20`. Narrow (<sm): single column, order h1, subtitle, form, list; each row wraps (`flex flex-wrap items-center gap-x-3 gap-y-2`, lines 2+ indented `pl-[52px]`).

Desktop sketch:
```
PLAYERS
6 Tracked Players · 1 backfilling

ADD A PLAYER            TRACKED PLAYERS                                  6
+---------------+       +----------------------------------------------------+
| RIOT ID       |       | (o) you#0001 [ADMIN] [EU]  * Active        [Remove] |
| [Name#Tag   ] |       | (o) ana#4040       [EU]  * Active [Make admin][Remove]|
| REGION        |       | (o) tobi#5555      [EU]  Backfilling 41%    [Remove] |
| [EU . Europe] |       |                          ======------               |
| [ Add player ]|       | (o) rex#777  [NA]  Removed · 23h 59m left   [Undo]   |
+---------------+       +----------------------------------------------------+
```

## Add form
- Visible `<label>`s: `text-[11px] uppercase tracking-wider text-muted-foreground` ("Riot ID", "Region").
- Riot ID: `Input` (`src/components/ui/input.tsx`), placeholder `Name#Tag`, `autoComplete="off"`, `spellCheck={false}`, `aria-describedby` to helper/error, `aria-invalid` on error. Helper `text-xs text-muted-foreground`: "Name#Tag, as shown in the Valorant client."
- Region: `Select` (`src/components/ui/select.tsx`; wiring example `src/components/layout/mode-select.tsx`), trigger `w-full`. Values: ap "AP · Asia Pacific", eu "EU · Europe", na "NA · North America", kr "KR · Korea", latam "LATAM · Latin America", br "BR · Brazil". Default eu (or the admin's region).
- Submit `Button` default variant `w-full` "Add player"; pending: disabled, "Adding…".
- Footer note `text-xs text-muted-foreground`: "Adding starts a Backfill of this player's Matches. Progress also shows in the sync chip."
- Validate on submit only, clear error on next keystroke. Trim, then `^.{3,16}#[A-Za-z0-9]{3,5}$`. Errors render as `<p id="riotid-error" role="alert" className="text-xs text-destructive">`:
  - empty: "Enter a Riot ID, like Name#1234."
  - bad format: "Use the format Name#Tag: 3 to 16 characters, #, then 3 to 5 characters."
  - duplicate active: "ana#4040 is already a Tracked Player."
  - duplicate removed (within 24 h): "ana#4040 was removed. Use Undo in the list to keep their Matches."
  - not found (async): "Could not find ana#4040 in EU. Nothing was changed."
  - server/network failure: `ErrorBox` text "Couldn't load this. Try again" with Retry.
- Do not clear the field on error. On success clear it and return focus to the Riot ID input.
- Async add: optimistic row "Looking up…" (pulsing dot). On failure it becomes an error row (`border border-destructive/40 bg-destructive/10 text-xs text-destructive`, `role="alert"`, "Dismiss" ghost button), kept client-side until dismissed.

## List panel
`div.overflow-hidden.rounded-lg.border.border-border.bg-card` with a header strip `flex items-center justify-between border-b border-border px-4 py-2.5` (h2 "Tracked players" left, `font-mono text-xs text-muted-foreground` count right, count outside the heading), then `<ul className="divide-y divide-border">`.

Row `li`: `flex flex-wrap items-center gap-x-3 gap-y-2 px-4 py-3 hover:bg-accent/40`. In order:
1. Avatar: `AgentIcon` (`src/components/atoms/agent-icon.tsx`) `size="lg"` (40px), via `resolveAgentIcons` / `getMainAgentIds` (Squad `HolderIcon` pattern). No main agent: Avatar fallback with first 2 letters of the Name (not the whole Riot ID). Admin: `ring-2 ring-primary ring-offset-2 ring-offset-card`.
2. Riot ID: `min-w-0 flex-1 truncate font-display text-lg font-semibold`; Tag as `<span className="text-muted-foreground">#Tag</span>` (split on `#`). Active/backfilling: `Link` via `profileHref` + `carryParams`, `rounded-md outline-none hover:underline focus-visible:ring-2 focus-visible:ring-ring`. Removed/looking-up: plain text.
3. Admin pill (admin only): `rounded-full bg-primary/15 px-2 py-0.5 text-xs text-primary` "Admin". Never amber.
4. Region badge: `rounded-full bg-muted px-2 py-0.5 font-mono text-xs uppercase text-muted-foreground`.
5. Status (`sm:w-52`), see below.
6. Actions `ml-auto flex gap-2`, default Button size (h-8): "Make admin" `variant="outline"` (hidden on admin row; disabled on removed/error rows); "Remove" `variant="ghost" className="text-muted-foreground hover:bg-destructive/10 hover:text-destructive"`; "Undo" `variant="outline"`. Accessible names keep the visible words: `Make admin<span className="sr-only"> for ana#4040</span>` (same for Remove, Undo); no `aria-label` that drops them.

Order: admin first, then active/backfilling in add order, then removed last. `key={puuid}`. Removed rows `opacity-60`.

### Status (one `PlayerStatus` component)
- Active: `StatusDot` idle (`size-2 rounded-full bg-muted-foreground`) + `font-mono text-xs text-muted-foreground` "Active".
- Looking up…: `animate-pulse bg-primary` dot + "Looking up…" in `text-primary`.
- Backfill queued: idle dot + "Backfill queued".
- Backfilling: pill `inline-flex items-center gap-2 rounded-full bg-primary/15 px-2 py-0.5 font-mono text-xs text-primary` with pulsing primary dot and "Backfilling 41%" (or "Backfilling · 340 saved"); a `ProgressBar` below.
- Removed: `font-mono text-xs text-muted-foreground` "Removed · 23h 59m left to undo" (from `removed_at + 24 h`, re-render every 60 s, never in a live region).
- Reuse `describeProgress`/`kindLabel` in `src/lib/sync-chip.ts` as the single source; extend `kindLabel` for `add_player`/`remove_player`.

### ProgressBar (new atom `src/components/atoms/progress-bar.tsx`)
```
<div role="progressbar" aria-label="Backfill progress for ana#4040" aria-valuemin={0} aria-valuemax={100} aria-valuenow={percent}
     className="h-1.5 w-full overflow-hidden rounded-full bg-muted">
  <div className="h-full rounded-full bg-primary" style={{ width: `${percent}%`, boxShadow: "0 0 8px var(--primary)" }} />
</div>
```
Indeterminate: omit `aria-valuenow`, fill `w-1/3 animate-pulse`. Do not refactor `RrProgress`. Also add `StatusDot` atom (`src/components/atoms/status-dot.tsx`, `{ active }`).

## Guards and Remove (Popover on the Remove button, `align="end"`, `className="w-72"`, `PopoverTitle`/`PopoverDescription`)
- Normal: title "Remove ana#4040?", body "They disappear from Home and Squad now. You can undo for 24 hours, then their data is purged." Buttons "Cancel" (outline, sm; default focus) and "Remove" (destructive, sm). On confirm: row becomes removed, announce "ana#4040 removed. Undo available for 24 hours.", focus moves to that row's Undo.
- Admin guard (other active players exist): title "ana#4040 is the admin", body "Make another player admin first, then remove this one.", single "OK". Remove stays enabled (a disabled button can't explain itself).
- Only remaining player: title "ana#4040 is the only Tracked Player", body "Add another player first.", single "OK".
- Undo: immediate; announce "ana#4040 restored."
- Make admin: immediate; announce "ana#4040 is now admin."; pill and ring move.

## Empty, loading, error (`src/components/layout/state-box.tsx`)
- Empty: form as normal; list column `EmptyBox message="No Tracked Player yet" hint="Add a Riot ID on the left. The first player you add becomes the admin."` (narrow: "above").
- Loading: `LoadingBox className="h-64"` as the Suspense fallback for the list.
- Error: `ErrorBox` from `error.tsx`.

## States
Row hover `hover:bg-accent/40`; links `focus-visible:ring-2 focus-visible:ring-ring`; buttons/Input/Select already carry focus and disabled styles; pending row actions `disabled` via `useTransition`; `aria-invalid` on Input.

## Accessibility
`h1` then two `section`s with `aria-labelledby`; native `<form>` submit; real labels; DOM focus order = visual order. One `<p role="status" aria-live="polite" className="sr-only">` for transitions (added, looking up, backfill complete, removed, restored, admin changed); errors `role="alert"`; never announce percentage ticks or the countdown. Progress bar is not live. Dots and ring `aria-hidden`. Status always has text, not colour alone.

## Also change
- `src/components/sync/sync-chip.tsx`: "Check the spelling in tracked-players.json" becomes "Check the spelling in Manage players (admin menu, top right):" (plain text, no link).
- `src/app/page.tsx` empty-state hint "Add a Riot ID to the config file and start the app." becomes "Use the admin menu (top right) and choose Manage players." (plain text, no link).
- `docs/design/ui-specifications.md`: header line says Players is reached only through the Admin avatar menu; add a Players section.

## New files
`src/app/players/page.tsx` (server), `player-editor.tsx` (client, `useOptimistic`, live region), `add-player-form.tsx`, `player-row.tsx`, `player-status.tsx`, `remove-player-popover.tsx` (colocated), `src/components/atoms/progress-bar.tsx`, `src/components/atoms/status-dot.tsx`.

## Out of scope
No search/filter, bulk actions, per-player settings, edit-in-place of a Riot ID, or Mode/Act controls on this page.

## Owner verdict (2026-12-10, from the prototype on branch `chore/141-editor-prototype`) — binding for the real build
- **Layout: variant A** (side add form + list panel, as specified above). Variants B (top bar + cards) and C (dense table + dialog) are rejected; they exist only on the prototype branch.
- **Players is not in the nav**: the avatar menu ("Manage players") is the only nav entry to `/players`.
- **Header avatar becomes an admin menu** (replaces the static "A" placeholder in `src/components/layout/site-header.tsx`):
  - Shows the active admin's icon (main agent via `getMainAgentIds` / `resolveAgentIcons`, fallback: first 2 letters of the Name); falls back to the "A" circle when there is no admin. Same size as today.
  - Opens on **hover** (about 100 ms open delay, 200 ms close delay) and on click/tap/keyboard (Popover, `align="end"`, `w-60`). Do not rely on hover alone.
  - **No admin yet** (fresh install, empty list): the avatar shows the "A" placeholder and the same menu opens with "No admin yet" and only "Manage players", so the first player can always be added.
  - Content: Riot ID (Name, muted #Tag) with an "Admin" pill, then links "View profile" (`profileHref` + `carryParams`) and "Manage players" (`/players`). Links close the menu.
  - Hover style: teal ring (`hover:ring-primary`, stays while open), `hover:scale-105`, pointer cursor, focus ring for keyboard. Trigger `aria-label="Admin menu"`.
  - **No native `title` tooltip** on this avatar (`AgentIcon` gets a `showTitle` prop, default true; the header passes false). Other agent icons keep their titles.
  - In the real build the header follows the database admin, so "Make admin" on the Players page updates it (the prototype's stubbed state did not).
- Reference implementation to reuse or rewrite properly: `src/components/layout/admin-menu.tsx`, `site-header.tsx`, `src/components/atoms/agent-icon.tsx` on the prototype branch. Prototype code has no tests; the real build needs them.
