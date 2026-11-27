# F10 · Content cache (valorant-api.com)

> Source tags (`[G]`, `[ADR-n]`, `[SPEC §n]`, `[PROTO]`…) and assumption/missing ids (A-n, M-n, C-n) are defined in [../reviews/artifact-inventory.md](../reviews/artifact-inventory.md).


1. **Overview** — Names and art for agents, maps, ranks, weapons and Acts `[SPEC §5]`.
2. **User stories** — As a viewer, I see real agent portraits, rank emblems, map art and Act names.
3. **Functional requirements** — Fetch the 5 endpoints in `api-contracts.md` §2 into `content`; refresh when a new `game_version` appears (**PROPOSED**).
4. **Business rules** — Images hot-linked from `media.valorant-api.com` `[PROTO]` (allowed in `next.config.ts`).
5. **User interactions** — None.
6. **UI states** — Missing content row → fall back to the name from the Match JSON (**PROPOSED**).
7. **API dependencies** — valorant-api.com (no key).
8. **Data models** — `content`.
9. **Validation** — Zod on used fields.
10. **Error handling** — Fetch failure keeps the previous cache.
11. **Acceptance criteria** — Fixture season id resolves to "V26 · ACT VI" (verified 2026-11-27) · every agent in fixtures has an icon.
