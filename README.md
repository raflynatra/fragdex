# Fragdex

Fragdex is a personal Valorant match tracker. A background worker pulls the Matches of a few Tracked Players from the [HenrikDev API](https://docs.henrikdev.xyz/) into a local SQLite database, and a Next.js web app shows stats, history and rank progress from it.

Fragdex signs users in with Discord or Google and is meant to run on a VPS behind HTTPS (see [ADR-6](docs/architecture/adr/006-hosted-on-a-vps-with-oauth.md) and [Deploy](#deploy)). It needs a persistent SQLite file, so use a host with a persistent disk, not a serverless platform.

`main` may hold unreleased work. For a stable version, use the [latest release](https://github.com/raflynatra/fragdex/releases/latest).

## Requirements

- Node.js 22 or newer (`better-sqlite3` requires `>=22`; CI uses 22).
- A HenrikDev API key per Squad (see the [HenrikDev docs](https://docs.henrikdev.xyz/) for how to get one). The Owner saves it in the Squad Settings; it is stored encrypted. Only needed to sync real data, not for the demo database below.

## Deploy

One VPS runs four containers with Docker Compose: `app` (the web app), `worker` (the sync loop), `caddy` (reverse proxy with automatic TLS) and a one-shot `migrate` that applies the database migrations before `app` and `worker` start. `app` and `worker` share one SQLite file on the named volume `fragdex-data` (same host, so WAL works). There is no registry or CI deploy: you build on the VPS.

### Prerequisites

- A VPS with Docker and the Compose plugin, ports 80 and 443 open.
- A domain whose DNS A/AAAA record points at the VPS (Caddy needs it to get the certificate).
- Discord and Google OAuth applications with these redirect URIs (replace the domain): `https://<your-domain>/api/auth/callback/discord` and `https://<your-domain>/api/auth/callback/google`.

### Configure

Create two git-ignored files next to `compose.yaml` (`.env*` is in `.gitignore`).

`.env` holds the domain Caddy serves (Compose reads it itself):

```bash
SITE_ADDRESS=fragdex.example.com
```

`.env.production` holds the secrets (start from `.env.example`). `app` and `worker` both load it; each refuses to start, naming the missing variable, when one it needs is absent (the process exits with status 1, so `restart: unless-stopped` keeps retrying and `docker compose logs` shows the message):

| Variable | Needed by | Purpose |
| --- | --- | --- |
| `SESSION_SECRET` | app | Signs session cookies (`openssl rand -base64 48`) |
| `PUBLIC_BASE_URL` | app | Public URL, `https://<your-domain>`, no trailing slash |
| `DISCORD_CLIENT_ID`, `DISCORD_CLIENT_SECRET` | app | Discord sign-in |
| `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` | app | Google sign-in |
| `OPERATOR_EMAIL` | app | Email of the Operator; their first sign-in claims the first Squad |
| `KEY_ENCRYPTION_SECRET` | worker (required), app (encrypts saved keys) | Encrypts the Squads' API Keys (`openssl rand -base64 48`). Changing it makes saved keys unreadable |
| `HENRIKDEV_API_KEY` | worker, optional | Migration only, see below |
| `HENRIKDEV_BASE_URL` | worker, optional | Override the HenrikDev API URL |

`FRAGDEX_DB_PATH` and `FRAGDEX_CONFIG_STATUS_PATH` are optional and default to files under `/app/data`, the volume; leave them alone.

### First start

```bash
docker compose build
docker compose up -d
docker compose logs -f
```

`migrate` creates the database on the volume and applies the migrations, then `app` and `worker` start. On an existing database that already has players, the worker then runs the one-time legacy migration: it creates the Squad "Squad" from the old player list. If `HENRIKDEV_API_KEY` is set in `.env.production`, it is encrypted into that Squad as its key, but only while the Squad has no Owner and no key; it is never read after that. Then sign in with the account whose email is `OPERATOR_EMAIL`: that first sign-in claims the Squad as Owner and links you to the old admin player. A fresh instance starts empty and Squads are created in the app.

### Updating

```bash
git pull
docker compose build
docker compose up -d
```

Migrations run again before the containers restart. Take a [backup](#backups) first: nothing undoes a migration.

### Backups

`.backup` makes a consistent copy while `app` and `worker` keep writing. The image has the `sqlite3` CLI. Run this nightly from the VPS crontab (`crontab -e`, adjust the path):

```cron
15 3 * * * cd /srv/fragdex && mkdir -p backups && docker compose exec -T app sqlite3 /app/data/fragdex.db ".backup /tmp/backup.db" && docker compose cp app:/tmp/backup.db backups/fragdex-$(date +\%F).db && find backups -name 'fragdex-*.db' -mtime +14 -delete
```

This keeps 14 days under `backups/` on the host. Also copy that folder off the VPS, or a lost disk loses the backups with the data.

### Restore

```bash
docker compose stop app worker
docker compose run --rm --no-deps -v "$PWD/backups:/backups:ro" app sh -c 'rm -f /app/data/fragdex.db-wal /app/data/fragdex.db-shm && cp /backups/fragdex-YYYY-MM-DD.db /app/data/fragdex.db'
docker compose up -d
```

Removing the `-wal` and `-shm` files matters: stale ones would be replayed on top of the restored file.

## Local setup

```bash
npm install
```

Copy `.env.example` to `.env.local` in the repo root and fill in every value:

```bash
cp .env.example .env.local
```

- `SESSION_SECRET` and `KEY_ENCRYPTION_SECRET`: long random strings (e.g. `openssl rand -base64 48`). The web app and the worker share `KEY_ENCRYPTION_SECRET`, which encrypts the Squads' API Keys.
- `PUBLIC_BASE_URL`: `http://localhost:3000` for a local run. If you run on another port via `PORT`, change the port here too.
- Discord and Google OAuth credentials. In both OAuth apps, register the redirect URI for your `PUBLIC_BASE_URL`: `<PUBLIC_BASE_URL>/api/auth/callback/discord` in Discord and `<PUBLIC_BASE_URL>/api/auth/callback/google` in Google (e.g. `http://localhost:3000/api/auth/callback/discord`). The port must match the one the app runs on.
- `OPERATOR_EMAIL`: the email of the sign-in account you will use; its first sign-in claims the first Squad (see [Local first start](#local-first-start)).

The web app and the worker each refuse to start, naming the missing variable, when one they need is absent.

Optional environment variables (defaults shown):

| Variable | Default | Purpose |
| --- | --- | --- |
| `FRAGDEX_DB_PATH` | `data/fragdex.db` | SQLite database file |
| `FRAGDEX_CONFIG_STATUS_PATH` | `data/config-status.json` | Config status file the worker writes for the web app |
| `HENRIKDEV_BASE_URL` | HenrikDev's public API URL | Override the API base URL |
| `HENRIKDEV_API_KEY` | unset | Migration only: on a database whose first Squad is not yet claimed and has no key, the worker encrypts this key into it once. Never read after that |

### Tracked Players

Sign-in is required. Each Squad has its own Tracked Players, managed by the Squad's Owner on the Squad's Settings page (`/s/<squadSlug>/settings`). There the Owner can add a player (Riot ID as `Name#Tag` plus region), remove one and undo a removal within 24 hours. Adding starts a Backfill; progress shows in the sync chip. The Owner also links each person in the Squad to one of its players (their Linked Player) under Settings → Members, one person per player. The Account page shows the link read-only.

There is no `tracked-players.json` import any more: a fresh instance starts empty and Squads are created in the app.

### Database

Apply the migrations (this creates the `data/` folder if it is missing):

```bash
npm run db:migrate
```

The worker also migrates the database when it starts, so this step is only needed if you want the schema before the first run.

## Run

The web app does not sync anything itself; the worker does. Without the worker running, no Matches are synced and the one-time legacy migration (see [Local first start](#local-first-start)) never runs.

Build once, then start the web app and the worker together:

```bash
npm run build
npm start
```

Open <http://localhost:3000>. The worker syncs at start, every 15 minutes and whenever a sync is queued from the app. Stopping either process stops both.

For development, `npm run dev` starts only the web app, not the worker. Run the worker in a second terminal:

```bash
npm run dev                                         # terminal 1: web app
npx tsx --env-file-if-exists=.env.local worker.ts   # terminal 2: worker
```

### Local first start

A fresh database starts empty: sign in with the `OPERATOR_EMAIL` account and create a Squad in the app.

On an existing database from before Squads (one that already has players), follow this order:

1. Start the worker first (`npm start`, or the worker command above). It migrates the database and runs the one-time legacy migration, which creates the Squad "Squad" from the old player list.
2. Then sign in with the account whose email is `OPERATOR_EMAIL`. That first sign-in claims the Squad as Owner and links you to the old admin player.

Do not create a Squad in the app before the worker has run once. The legacy migration only runs while no Squad exists, so creating one first means the old players are never migrated.

### Upgrading from 0.1.0

Version 0.1.0 was first published as 1.0.0 in December 2026, so an older copy may still call itself 1.0.0. If yours has no sign-in, it's 0.1.0.

Version 1.0.0 needs sign-in and new settings, so it doesn't start on a 0.1.0 setup until you do this:

1. Stop the app and copy the `data/` folder somewhere safe. The upgrade changes the database, and nothing changes it back.
2. Get the new version, then run `npm install`. If it stops at `better-sqlite3` asking for Python, run `npm install --ignore-scripts` instead: the package already includes built files.
3. Fill in the new values in `.env.local` (see [Local setup](#local-setup)). Keep `HENRIKDEV_API_KEY` for the first start: the worker encrypts it into your first Squad.
4. Run `npm run build` and `npm start`, and follow [Local first start](#local-first-start) for an existing database: let the worker run before you sign in with the `OPERATOR_EMAIL` account.
5. Once the Squad's Settings show the API Key as "Valid", you can delete `HENRIKDEV_API_KEY`. `tracked-players.json` is no longer read.

Old page links (`/p/...`, `/m/...`, `/squad`, `/compare`) no longer work. Pages now live under `/s/<squad>/...`.

## Try it with demo data

To see the app populated without an API key or a real sync, build a demo database and point the app at it:

```bash
mkdir -p data
npm run db:seed
```

Then add this line to `.env.local` and run the app (`npm run dev`, or build and `npm start`):

```bash
FRAGDEX_DB_PATH=data/fragdex.fixture.db
```

`db:seed` writes `data/fragdex.fixture.db` (or the path you pass: `npm run db:seed -- <path>`). It only rebuilds files it created itself and refuses to overwrite any other database (so don't point it at one made by `db:migrate`; use a separate path). The demo needs no `tracked-players.json`. The demo database already holds its players, so the worker does not import any file into it; remove the line from `.env.local` to go back to your real data.

## Tests

```bash
npm test            # unit and integration tests (Vitest)
npm run test:e2e    # end-to-end tests (Playwright; run `npx playwright install` once for the browsers); dev server locally, production build in CI
npm run test:perf   # performance tests
npm run lint
npm run typecheck
```

To run the e2e suite like CI (production build, real Tailwind): `npm run build && E2E_PRODUCTION=1 npm run test:e2e`. It needs a real `node_modules`, not a worktree junction.

Smoke test: [docs/smoke-test.md](docs/smoke-test.md) is a manual checklist for a run against the real HenrikDev API.

## License

[MIT](LICENSE). Fragdex is not affiliated with or endorsed by Riot Games or HenrikDev. Riot Games content (agent and map art, game data) belongs to Riot Games.
