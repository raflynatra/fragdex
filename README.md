# Fragdex

Fragdex is a personal Valorant match tracker. A background worker pulls the Matches of a few Tracked Players from the [HenrikDev API](https://docs.henrikdev.xyz/) into a local SQLite database, and a Next.js web app shows stats, history and rank progress from it.

Fragdex runs on your own PC and is meant to be reached only from that PC or your home LAN (see [ADR-2](docs/architecture/adr/002-self-hosted-sqlite-lan-only.md)). It has no login and no hosted deployment: it needs a persistent local SQLite file, so do not expose it to the internet.

`main` may hold unreleased work. For a stable version, use the [latest release](https://github.com/raflynatra/fragdex/releases/latest).

## Requirements

- Node.js 22 or newer (`better-sqlite3` requires `>=22`; CI uses 22).
- A HenrikDev API key, set as `HENRIKDEV_API_KEY` (see the [HenrikDev docs](https://docs.henrikdev.xyz/) for how to get one). Only needed to sync real data, not for the demo database below.

## Setup

```bash
npm install
```

Create `.env.local` in the repo root:

```bash
HENRIKDEV_API_KEY=your-key-here
```

Optional environment variables (defaults shown):

| Variable | Default | Purpose |
| --- | --- | --- |
| `FRAGDEX_DB_PATH` | `data/fragdex.db` | SQLite database file |
| `FRAGDEX_CONFIG_PATH` | `tracked-players.json` | Tracked Players config file |
| `FRAGDEX_CONFIG_STATUS_PATH` | `data/config-status.json` | Config status file the worker writes for the web app |
| `HENRIKDEV_BASE_URL` | HenrikDev's public API URL | Override the API base URL |

### Tracked Players

Copy the example and edit it:

```bash
cp tracked-players.example.json tracked-players.json
```

```json
{
  "admin": "ExamplePlayer#0000",
  "players": [
    { "riotId": "ExamplePlayer#0000", "region": "ap" },
    { "riotId": "AnotherExample#0001", "region": "ap" }
  ]
}
```

- `players` needs at least one entry; `riotId` is `Name#Tag` and must not repeat.
- `region` is one of `ap`, `eu`, `na`, `kr`, `latam`, `br`.
- `admin` must be one of the listed Riot IDs.

The worker re-reads this file while running, so edits take effect without a restart. A bad edit keeps the previous list.

### Database

Apply the migrations (this creates the `data/` folder if it is missing):

```bash
npm run db:migrate
```

The worker also migrates the database when it starts, so this step is only needed if you want the schema before the first run.

## Run

Build once, then start the web app and the worker together:

```bash
npm run build
npm start
```

Open <http://localhost:3000>. The worker syncs at start, every 30 minutes and whenever a sync is queued from the app. Stopping either process stops both.

For development, run the web app with `npm run dev` and the worker in a second terminal:

```bash
npx tsx --env-file-if-exists=.env.local worker.ts
```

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

`db:seed` writes `data/fragdex.fixture.db` (or the path you pass: `npm run db:seed -- <path>`). It only rebuilds files it created itself and refuses to overwrite any other database (so don't point it at one made by `db:migrate`; use a separate path). The demo needs no `tracked-players.json`. If you run the worker against the demo database it will start syncing the Tracked Players from your config into it, so remove the line from `.env.local` to go back to your real data.

## Tests

```bash
npm test            # unit and integration tests (Vitest)
npm run test:e2e    # end-to-end tests (Playwright; run `npx playwright install` once for the browsers)
npm run test:perf   # performance tests
npm run lint
npm run typecheck
```

Smoke test: [docs/smoke-test.md](docs/smoke-test.md) is a manual checklist for a run against the real HenrikDev API.

## License

[MIT](LICENSE). Fragdex is not affiliated with or endorsed by Riot Games or HenrikDev. Riot Games content (agent and map art, game data) belongs to Riot Games.
