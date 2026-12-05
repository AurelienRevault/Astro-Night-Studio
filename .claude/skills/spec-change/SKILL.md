---
name: spec-change
description: Adds or changes features and use cases in docs/specs when a new idea, a decision or something learned during implementation changes what the app must do; keeps IDs, STATUS.md and decisions.md consistent. Use when Aurélien says "ajoute une fonctionnalité", "nouvelle idée", "change la spec", or when implementation reveals a gap.
argument-hint: "<what changes>"
---

# Change the specification

Request: `$ARGUMENTS`.

1. Find where it belongs: read `docs/specs/README.md` (map and template), then the epic file(s).
   Search existing use cases first (`grep -rn "<keyword>" docs/specs`) to avoid duplicates.
2. Decide the change:
   - new behaviour in an existing feature → new use case with the next free `UC` number of that feature;
   - new capability → new feature with the next free `F` number of the epic, using the template;
   - new area → new epic with the next free `E` number, a new file, and a row in the map;
   - behaviour that changes → edit the use case; a dropped one keeps its ID with `(withdrawn)` in its title.
   Never renumber.
3. Write it with the template: Goal, Depends on, Packages, Principles, and use cases with Given / When /
   Then lines that a test can check, and a **Tests** line. Numbers and thresholds with their source.
   Unclear points: ask Aurélien (AskUserQuestion) before writing, rather than guessing.
4. Update `docs/STATUS.md`: a row for a new feature (status `todo`, dependencies), a note on a changed
   feature (a `done` feature with a new use case becomes `partial`), and **Next up** if it changes priorities.
5. If it is a decision (a choice between options), add a row at the top of `docs/product/decisions.md`.
6. Run `pnpm spec:coverage --check` to catch broken references.
7. Summarize the change to Aurélien in French: IDs added or changed, impact on what is next.
