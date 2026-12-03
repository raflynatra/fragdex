# Claude Code Project Instructions

@AGENTS.md

## Claude Code Agent Configuration

The primary development workflow uses the Orchestrator.

Custom agents:

- orchestrator
- frontend
- backend
- qa
- ui-architect
- design-reviewer

Detailed agent instructions are located in:
`.claude/agents/`

## Development Workflow

For substantial feature development:

1. Review existing requirements and ADRs.
2. Use Matt Pocock's skills where appropriate.
3. Generate and review specifications.
4. Generate implementation tickets.
5. Obtain approval before implementation.
6. Delegate implementation to specialized agents, one GitHub issue per branch (see Issues and branches).
7. Verify changes through code review and QA.
8. Commit finished work (see Commits).

## Open questions

- Whenever a decision belongs to the user (open question, ambiguity the docs don't settle, scope choice, approval), ask with the `AskUserQuestion` tool. Don't leave questions as prose in the report.
- Give 2–4 options with a recommended one first. Group related questions into one call.
- Subagents cannot ask the user. They list open questions under "Decisions for the user" at the top of their final report, each with options and a recommendation. The main session turns that list into an `AskUserQuestion` call before doing anything else.
- Never guess an open question; keep going on work that doesn't depend on the answer.

## Issues and branches

GitHub issues (S01–S42 in `raflynatra/fragdex`) are the source of truth for work. `docs/implementation/implementation-plan.md` modules (M0–M12) are background only.

- One issue = one branch = one PR. Never work directly on `main`.
- Pick only `ready-for-agent` issues whose blockers (see `docs/agents/issue-tracker.md`) are closed. Skip `needs-info` and `needs-triage`.
- Branch name: `<type>/<issue-number>-<short-slug>`, where `<type>` is the conventional-commit type of the work (`feat`, `fix`, `chore`, `docs`, `refactor`, `test`), e.g. `chore/1-base-cleanup`, `feat/20-profile-route-and-hero`. Cut from an up-to-date `main`.
- Before starting the next issue: (1) pull `main` in the main checkout (`git pull --ff-only origin main`); (2) delete the worktrees of every resolved issue (issue closed, PR merged): first remove its `node_modules` junction with `rmdir` (never `rm -rf` or a recursive delete, which follows the junction into the shared `node_modules`), then `git worktree remove <path>`, then delete any leftover folder, then delete the merged local branch (`git branch -d <branch>`, never `-D`; it refuses an unmerged branch); keep worktrees and branches of issues still open or in review; (3) only then cut the new branch and worktree from the updated `main`.
- Never run `git stash` in a worktree: the stash list is shared by all worktrees, so parallel agents swap each other's changes. Commit instead.
- When starting, comment on the issue (`gh issue comment`) with the branch name. When finished, comment with commits, tests run and open questions.
- When QA passes, the orchestrator pushes the branch and opens the PR automatically: `gh pr create --base main` with a one-line conventional-commit title and a body that says `Closes #<issue-number>` (use the `mattpocock-skills:pr` skill for the body; no trailers). If QA is FAIL or BLOCKED, or a decision is open, open it as a draft instead.
- Merging the PR closes the issue automatically. Never close an issue manually, and never merge: the user merges.
- Acceptance criteria in the issue are the definition of done; `qa` checks against them.

## Project board

Issues are tracked on the GitHub Project "Fragdex" (`raflynatra` user project #3, `https://github.com/users/raflynatra/projects/3`). Status options and ids: `Todo` (`f75ad846`), `In Progress` (`47fc9ee4`), `In Review` (`c9fdd0da`), `Done` (`98236657`).

- The orchestrator moves the cards: set the issue's card to `In Progress` when it comments the branch name on the issue, and both the issue's and the PR's cards to `In Review` right after `gh pr create` (a draft PR stays `In Progress`; the PR card is added by Auto-add, so look it up by PR number). Never set `Done`; the project workflows do that when the PR merges or the issue closes.
- Find a card's item id by issue or PR number (always pass `--limit`, the default is 30 and misses cards):
  `gh project item-list 3 --owner raflynatra --limit 200 --format json -q '.items[]|select(.content.number==<number>)|.id'`
  If nothing comes back, add it first with `gh project item-add 3 --owner raflynatra --url <issue-or-pr-url>`. Then move it, with the option id of the target status:
  `gh project item-edit --id <item-id> --project-id PVT_kwHOA4iadM4Bt20D --field-id PVTSSF_lAHOA4iadM4Bt20Dzhr-F70 --single-select-option-id <option-id>`
- New issues land in the project through the **Auto-add to project** workflow, whose filter is `is:issue,pr is:open`. Set in the web UI only (`gh` can't edit workflows). PRs are included, so each unit of work has an issue card and a PR card (the PR says `Closes #<n>`). Auto-add only catches new or updated items; backfill older ones with `gh project item-add 3 --owner raflynatra --url <issue-url>`.

## Commits

This section overrides the global "leave work uncommitted" and "never commit `docs/`" rules for this repo.

- Agents commit their own finished work, including `docs/`. `frontend` and `backend` commit code; `orchestrator` commits `docs/` and anything else unowned. `qa`, `ui-architect` and `design-reviewer` never commit.
- One commit per ticket, or per logical chunk of a large ticket. Commit only after lint and tests pass.
- Message: a single conventional-commit line, no body, no trailers (no `Co-Authored-By`, no "Generated with Claude Code").
- Stage files by name; never `git add -A` or `git add .`. Never commit secrets (`.env*`) or SQLite database files.
- QA findings are fixed by the owning agent in a follow-up commit.
- Only the orchestrator pushes, and only the issue's own branch. Never push to `main`, never force-push, and never merge a PR; those need explicit user approval.

Do not duplicate project architecture or business requirements here.
Refer to the existing documentation under `docs/`.

## Agent skills

### Issue tracker

GitHub Issues in `raflynatra/fragdex` via the `gh` CLI. See `docs/agents/issue-tracker.md`.

### Triage labels

Default five: needs-triage, needs-info, ready-for-agent, ready-for-human, wontfix. See `docs/agents/triage-labels.md`.

### Domain docs

Single-context: glossary at `docs/discovery/glossary.md`, ADRs in `docs/architecture/adr/`. See `docs/agents/domain.md`.
