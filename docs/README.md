# Astro Night Studio — documentation

This folder is the single source of truth for **what** the app must do, **how far** it is, and
**what comes next**. It is written so that the app can be built in short sessions (one feature,
or a few use cases, per session) by a person or by Claude Code.

## Where to start

| You want to… | Open |
| --- | --- |
| Know where the project stands and what is next | [STATUS.md](STATUS.md) |
| See what was done in past sessions | [SESSIONS.md](SESSIONS.md) |
| Understand the product, its principles and its vocabulary | [product/vision.md](product/vision.md) |
| Know why something was decided | [product/decisions.md](product/decisions.md) |
| Read the specification of a feature | [specs/README.md](specs/README.md), then the epic file |
| Know how the code is organized | [reference/architecture.md](reference/architecture.md) |
| Know how a Vespera 2 night is processed by hand in Siril | [reference/siril-protocol.md](reference/siril-protocol.md) |
| Know which real nights serve as test data, and the expected results | [reference/test-dataset-m31.md](reference/test-dataset-m31.md) |
| Write or run tests | [testing/strategy.md](testing/strategy.md) |

## How the specification is organized

```
Theme (T1…T5)         a large area of the product          specs/T1-library/
  Epic (E01…E16)      a coherent set of features            specs/T1-library/E01-night-import.md
    Feature (F01.3)   something a user can see or use       a section of the epic file
      Use case        one scenario with acceptance          UC01.3.2, inside the feature
      (UC01.3.2)      criteria (Given / When / Then)
```

- **IDs never change** once written. A dropped use case is marked `withdrawn`, not deleted or renumbered.
- **Tests carry the ID** of the use case they check, in the test name:
  `it("UC01.3.2 keeps the frames where they are", …)`. `pnpm spec:coverage` uses these IDs to
  show which use cases are tested.
- **Status lives in one place**: [STATUS.md](STATUS.md). Spec files describe behaviour only.

## The development loop (one short session)

1. `/next-feature` — picks the next ready feature from STATUS.md and shows its use cases.
2. `/implement-feature F05.4` — tests first, then code, then review; the feature is done when its
   Definition of Done ([testing/strategy.md](testing/strategy.md#definition-of-done)) is met.
3. `/verify` — typecheck, unit tests, Rust tests, end-to-end tests, spec coverage.
4. `/close-session` — updates STATUS.md and SESSIONS.md and proposes the commit message.

`/project-status` gives a summary at any time; `/spec-change` adds or changes a feature when a
new idea or a correction comes up. These skills and the agents they use live in `.claude/`.

## Language

Everything in this repository is in English, documentation included, because the project may
become open source. Design documents written in French during the early sessions are kept in the
claude.ai project *Astrophotographie* and are summarized here (see
[product/decisions.md](product/decisions.md#sources)).
