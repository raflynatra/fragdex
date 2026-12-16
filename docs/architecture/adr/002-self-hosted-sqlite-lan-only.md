# Self-hosted on the Admin's PC with SQLite, LAN-only

The tracker runs on the Admin's own PC with a local SQLite file, reachable only from that PC or the home LAN — not on Vercel (no persistent disk for SQLite) or a paid host. Consequences: Syncs only happen while the PC is on (missed Matches are caught up on next start, within the API's history window), there is no login because nothing is internet-facing, and the Tracked Player list is a config file edited by the Admin. Exposing it to friends outside the LAN later means adding a tunnel and auth.

**Superseded 2026-12-16 by ADR-006** (hosted on a VPS behind sign-in).
