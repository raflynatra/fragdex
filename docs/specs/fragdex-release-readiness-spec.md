# Fragdex release readiness (spec and ticket draft)

Status: draft, awaiting approval. Context: v1 backlog S01-S42 is closed; `main` passes typecheck, lint, 294 unit tests and build. Hosting stays local-only (ADR-2, v1 spec §15).

## Findings

- `README.md` is still the create-next-app boilerplate and points at Vercel, which ADR-2 rejected.
- `tests/` is gitignored, so fixture-based tests (`src/lib/henrikdev/client.test.ts`, `src/content/cache.test.ts` and others) skip silently via `describe.skipIf(!hasFixtures)`. CI never runs them.
- `.github/workflows/pr-checks.yml` has no e2e job. PR #122's check failed once because `npm ci` rebuilt `better-sqlite3` from source and the Node headers download got `ECONNRESET`.
- `scripts/anonymise-fixtures.mjs` already replaces third-party Riot IDs and PUUIDs with fakes (`Player<N>#<1000+N>`); v1 spec §15 left "handled separately".

## Decisions (owner, 2026-12-07)

1. Scope: real README, fixture hygiene, CI robustness, live smoke test.
2. Fixtures: commit fully anonymised fixtures (tracked player included); a missing fixture fails instead of skipping.
3. E2E: runs in CI as its own job.

## Tickets

### R1 Real README (`docs`)
Replace the boilerplate with: what Fragdex is, local-only note (ADR-2), requirements (Node version, HenrikDev API key and env var names), `tracked-players.json` from `tracked-players.example.json`, `db:migrate`, running the app and `worker.ts`, `db:seed`, and the test commands (`test`, `test:e2e`, `test:perf`).
Acceptance: a fresh clone follows the README to a running app with seeded data; no Vercel or create-next-app text remains; env var names match the code.
Blockers: none.

### R2 Commit anonymised fixtures (`test`)
Extend `scripts/anonymise-fixtures.mjs` to fake the tracked player too (owner decision: no real Riot ID is committed) and make tests independent of the real identity; run it; verify by script that no original Riot ID, tag or PUUID remains; un-ignore `tests/fixtures/` in `.gitignore`; commit the fixtures. Replace each `describe.skipIf(!hasFixtures)` with a hard failure when fixtures are missing.
Acceptance: `git ls-files tests/fixtures` lists the fixtures; a scan finds only fake identities; deleting a fixture makes the suite fail; the previously skipped tests run locally and in CI.
Blockers: none.

### R3 CI robustness and e2e job (`ci`)
Stop the `better-sqlite3` source-build flake (pin a Node version that has prebuilt binaries for `better-sqlite3` ^13, or cache node-gyp headers); add a separate `e2e` job that installs and caches Playwright browsers and runs `npm run test:e2e`.
Acceptance: `npm ci` takes the prebuilt path in the workflow log; lint/typecheck/test/build job and e2e job both run on a PR; e2e failure does not hide the other job's result.
Blockers: R2 (e2e and unit tests need the committed fixtures).

### R4 Live smoke test checklist (`docs`)
Add `docs/` checklist for a manual run against the real HenrikDev API with the owner's tracked players: first sync and backfill, a re-sync, rate-limit behaviour, a removed Tracked Player, and each page rendering real data. The owner runs it and records results on the issue.
Acceptance: checklist exists and is linked from the README; each step names the expected result; the owner's run is recorded as an issue comment.
Blockers: R1. `ready-for-human` (needs the owner's API key).

## Order

R1 and R2 in parallel, then R3, then R4.
