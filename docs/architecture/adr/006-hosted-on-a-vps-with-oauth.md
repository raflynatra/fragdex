# Hosted on a VPS behind Discord/Google sign-in

**Status:** proposed (owner, 2026-12-16). Supersedes ADR-002.

Fragdex moves from the Admin's PC to an internet-facing VPS (or container host with a persistent volume), so friends outside the home LAN can use it. The two-process shape stays: `next start` plus `worker.ts` sharing one SQLite file on the volume, so ADR-003 and ADR-004 are unchanged. Every page needs a signed-in User; sign-in is OAuth only (Discord and Google), so the app stores no passwords. Rejected: Vercel with managed Postgres (no long-lived worker, so the sync loop and the per-key rate limiting would have to be rebuilt on cron or a queue service, and the data layer moved off SQLite); email magic links (need an email provider); passwords (we would own hashing, resets and brute-force protection).

Consequences: the app needs TLS, a reverse proxy and SQLite backups on the VPS; NFR-1 ("LAN-only, no login") and v1 spec §12 are replaced; server actions that mutate data must check the session and Squad role.
