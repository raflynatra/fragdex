# Multi-tenant Squads, each paying for Syncs with its own API Key

**Status:** proposed (owner, 2026-12-16). Amends ADR-005.

One instance hosts many Squads. A Squad has one Owner, Members who join by a revocable Invite Link, its own Tracked Player list and its own HenrikDev API Key. Squads are visible only to their Members, and every Squad page is routed under `/s/[squadSlug]`. Player, Match and MMR data stays global and stored once (ADR-004): a Squad is a list of PUUIDs, and stats are filtered to it. A player tracked by several Squads is synced once, with whichever of those Squads' valid keys has the most spare capacity; the worker keeps one rate limiter per key instead of one global limiter. Keys are checked with a test call when saved, encrypted at rest with AES-GCM under a server secret, and never sent back to the browser (only the last four characters are shown). Removal hides a player from one Squad; syncing stops and the 24 h purge (F03) starts only when no Squad tracks them.

Sign-up is invite-only for now: the Operator approves Creators on an admin page (the Operator is set by an env var), and other Users can only join Squads by Invite Link. Open sign-up is on the roadmap. The existing single-squad data becomes the first Squad, owned by the Operator, and its `HENRIKDEV_API_KEY` becomes that Squad's encrypted key.

Rejected: one shared server key (every Squad would share one rate limit and the Operator would pay for everyone); fully isolated per-Squad data (duplicate storage and API calls for shared players); the active Squad in a cookie (shared links would open in the wrong Squad).

Consequences: the scheduled Sync drops from every 30 min (v1 A-7) to every 15 min per Tracked Player, since the VPS is always on and each key has its own limit; new tables for users, sessions, Squads, Squad members, invites and keys; job rows and Syncs carry the key used; ADR-005's "no login on the editor" is replaced by Owner-only Settings. Supersedes `HENRIKDEV_API_KEY` in `.env.local` as the source of keys (it is read once by the migration only).
