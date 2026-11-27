# Documentation

```
docs/
├── product-technical-spec.md  ← copy of the shared spec doc (one file, all of it)
├── agents/           how the engineering skills use this repo (issue tracker, triage labels, domain docs)
├── discovery/        what we are building and why
│   ├── requirements.md
│   ├── glossary.md            ← canonical domain terms (was GLOSSARY.md at repo root)
│   └── user-flows.md
├── architecture/     how it is built
│   ├── adr/                   ← 001–004, decisions as made
│   └── system-architecture.md
├── design/           how it looks
│   ├── prototype/             ← screenshots of the chosen variants
│   ├── design-system.md
│   └── ui-specifications.md
├── api/              data in and out
│   ├── api-findings.md        ← verified HenrikDev facts
│   ├── api-contracts.md
│   └── data-models.md
└── implementation/   how we build it
    ├── feature-specifications/ ← F01–F10
    ├── implementation-plan.md
    ├── task-breakdown.md
    └── reviews/
        ├── artifact-inventory.md     ← conflicts, assumptions, missing requirements
        ├── architecture-validation.md
        └── readiness-report.md       ← READY / BLOCKED, decisions requested
```

Start with `discovery/requirements.md`, then `implementation/reviews/readiness-report.md` for what is open. Outside this folder: real API fixtures in `tests/fixtures/henrikdev/`, prototype code on branch `prototype/ui-variants`. The shared spec doc https://claude.ai/artifact/LY9miTouS2SpLhrRuxe3Jc is copied to `product-technical-spec.md` (refresh it with the doc's Export → Markdown after the doc changes).
