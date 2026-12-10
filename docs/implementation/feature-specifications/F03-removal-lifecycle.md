# F3 · Removal lifecycle

> Source tags (`[G]`, `[ADR-n]`, `[SPEC §n]`, `[PROTO]`…) and assumption/missing ids (A-n, M-n, C-n) are defined in [../reviews/artifact-inventory.md](../reviews/artifact-inventory.md).


1. **Overview** — Removing a friend (v1: deleting from the config file; v1.1: Remove on the Players page, `[ADR-5]`) hides them at once and purges their data after 24 h `[G]` `[SPEC §8]`.
2. **User stories** — As a friend who withdraws consent, my data is gone within a day. · As the Admin, an accidental deletion can be undone within 24 h.
3. **Functional requirements** — Missing from config → `status=removed`, `removed_at=now`, excluded from pages and Sync; back in config within 24 h → `active`, no refetch; after 24 h → `purge` job.
4. **Business rules** — Purge keeps Matches that another Tracked Player was in `[SPEC §8]`; deletes player row, aliases, MMR history, unshared Matches `data-models.md` §4.
5. **User interactions** — v1: file edit. v1.1: Remove and Undo on the Players page `[ADR-5]`.
6. **UI states** — Removed players vanish from every page immediately.
7. **API dependencies** — None.
8. **Data models** — `players.status/removed_at`, `sync_jobs(kind=purge)`.
9. **Validation** — Purge never runs off an invalid config read (F1).
10. **Error handling** — Purge failure: job failed, retried next interval; partial purge must be transactional (**PROPOSED**).
11. **Acceptance criteria** — Removed player absent from Home/Squad within one config reload · re-adding within 24 h restores all stats with zero API calls · after purge, a shared Match still renders for the remaining friend.
