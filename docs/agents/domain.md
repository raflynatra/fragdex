# Domain Docs

How the engineering skills should consume this repo's domain documentation when exploring the codebase.

## Before exploring, read these

- **`docs/discovery/glossary.md`**: this repo's glossary (not a root `GLOSSARY.md`).
- **`docs/architecture/adr/`**: read ADRs that touch the area you're about to work in. Files use 3-digit numbers (`001-henrikdev-as-data-source.md`); a new ADR takes the next number.

If any of these files don't exist, **proceed silently**. Don't flag their absence; don't suggest creating them upfront. The `/domain-modeling` skill (reached via `/grill-with-docs` and `/improve-codebase-architecture`) creates them lazily when terms or decisions actually get resolved.

## File structure

Single-context repo:

```
/
├── docs/
│   ├── discovery/glossary.md
│   └── architecture/adr/
│       ├── 001-henrikdev-as-data-source.md
│       └── …
└── src/
```

## Use the glossary's vocabulary

When your output names a domain concept (in an issue title, a refactor proposal, a hypothesis, a test name), use the term as defined in `docs/discovery/glossary.md`. Don't drift to synonyms the glossary explicitly avoids.

If the concept you need isn't in the glossary yet, that's a signal: either you're inventing language the project doesn't use (reconsider) or there's a real gap (note it for `/domain-modeling`).

## Flag ADR conflicts

If your output contradicts an existing ADR, surface it explicitly rather than silently overriding:

> _Contradicts ADR 004 (raw match JSON is the source of truth), but worth reopening because…_
