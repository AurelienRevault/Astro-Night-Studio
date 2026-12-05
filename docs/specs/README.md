# Specifications

Behaviour of the app, organized as **themes → epics → features → use cases**. Status and
order of work are in [../STATUS.md](../STATUS.md), not here.

## Map

| Theme | Epic | File |
| --- | --- | --- |
| **T1 Library** — nights, objects, sites | E01 Manual night import | [T1-library/E01-night-import.md](T1-library/E01-night-import.md) |
| | E02 Automatic import from the telescope | [T1-library/E02-telescope-import.md](T1-library/E02-telescope-import.md) |
| | E03 Night journal and night page | [T1-library/E03-night-journal.md](T1-library/E03-night-journal.md) |
| | E04 Catalog and object pages | [T1-library/E04-catalog.md](T1-library/E04-catalog.md) |
| | E05 Observing sites | [T1-library/E05-sites.md](T1-library/E05-sites.md) |
| | E06 Merging nights | [T1-library/E06-merge.md](T1-library/E06-merge.md) |
| **T2 Quality** — measuring nights and stacks | E07 Night diagnostic | [T2-quality/E07-night-diagnostic.md](T2-quality/E07-night-diagnostic.md) |
| | E08 Stacking and quality report | [T2-quality/E08-stacking.md](T2-quality/E08-stacking.md) |
| **T3 Processing** — from stack to final image | E09 Processing pipeline and version tree | [T3-processing/E09-pipeline.md](T3-processing/E09-pipeline.md) |
| | E10 Processing steps | [T3-processing/E10-steps.md](T3-processing/E10-steps.md) |
| | E11 Framing | [T3-processing/E11-framing.md](T3-processing/E11-framing.md) |
| | E12 Final image and export | [T3-processing/E12-export.md](T3-processing/E12-export.md) |
| **T4 Environment** — installation | E13 Installation check and repair | [T4-environment/E13-installation.md](T4-environment/E13-installation.md) |
| **T5 Platform** — foundations and quality | E14 Foundations (i18n, profiles, CI, packaging) | [T5-platform/E14-foundations.md](T5-platform/E14-foundations.md) |
| | E15 Test harness | [T5-platform/E15-test-harness.md](T5-platform/E15-test-harness.md) |
| | E16 Later | [T5-platform/E16-later.md](T5-platform/E16-later.md) |

## IDs

- Epic `E07`, feature `F07.3` (third feature of E07), use case `UC07.3.2` (second use case of F07.3).
- IDs are never reused or renumbered. A use case dropped later keeps its ID with `(withdrawn)` in its title.
- A new feature takes the next free number in its epic; a new epic the next free number overall.

## Writing a feature

Copy this block into the epic file (the `/spec-change` skill does it):

```markdown
## FNN.n Short title

**Goal**: one sentence — what the user gains.
**Depends on**: F07.1, F08.2 (example: features that must be done first), or —
**Packages**: core, importer, ui
**Principles**: P4, P6 (from product/vision.md, the ones this feature must honour)

### UCNN.n.m Scenario title
- **Given** the starting situation
- **When** what the user (or the app) does
- **Then** what must be observable — each line is checkable by a test
- **Tests**: unit (package, what is checked) · e2e (screen, what is checked) · acceptance (night) — or "manual" with the reason

**Notes**: data, thresholds, sources, open questions.
```

Rules for use cases:

- One use case = one scenario a test can check. Error and edge cases get their own use case.
- **Then** lines are observable facts (a file exists, a value, a text code, an element on screen),
  never "works well".
- User-facing texts are named by their meaning, not quoted: the exact words live in `i18n`.
- Thresholds and numbers come with their source (a measured night, a decision).
