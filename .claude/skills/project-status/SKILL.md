---
name: project-status
description: Summarizes where Astro Night Studio stands — progress per theme and milestone, what was done recently, what is next, what is blocked, test coverage. Use when Aurélien asks "où en est-on", "état d'avancement", "status", or after a break.
argument-hint: "[audit]"
---

# Project status

1. Read `docs/STATUS.md` (statuses, Next up, milestones, bugs) and the last 3 entries of `docs/SESSIONS.md`.
2. Run `pnpm spec:coverage` for the per-feature table and the tested / total use cases.
3. Answer in French, in this order, in under 25 lines:
   - one sentence: the current milestone and how far it is;
   - a small table per theme: done / partial / todo / later counts;
   - last session: what was done;
   - next 3 items of **Next up**, with their dependencies;
   - blocked items and open decisions waiting for Aurélien;
   - test coverage: use cases tested / total, and features `done` with untested use cases (a warning).

## `audit` mode

If `$ARGUMENTS` is `audit`, also check the statuses against the code: for each feature marked
`done`, `partial` or `verify`, look for its behaviour in the code and its tests, and for each use case
say implemented / not found / tested. Propose corrections to STATUS.md (do not write them without
Aurélien's go), and propose test names to backfill with the `test-writer` agent.
