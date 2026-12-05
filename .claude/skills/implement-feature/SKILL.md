---
name: implement-feature
description: Implements one feature (or a subset of its use cases) end to end — tests first with the test-writer agent, code, verification, review with the reviewer and ux-reviewer agents — until its Definition of Done is met. Use after /next-feature, or when Aurélien says "implémente F05.4" / "go".
argument-hint: "<F id> [UC ids]"
---

# Implement a feature

Scope: `$ARGUMENTS` (a feature ID, optionally a list of use case IDs). Work only on that scope.
Create a task list with one item per step below.

1. **Read** the feature in `docs/specs/`, `docs/testing/strategy.md`, `CLAUDE.md`, and the code it touches.
   If a use case is ambiguous or contradicts the code, stop and ask (or run `/spec-change` with Aurélien's answer).
2. **Mark** the feature as being worked on: no status change yet, just note it in your task list.
3. **Tests first**: delegate to the `test-writer` agent with the feature ID, the use cases in scope and
   "code not written yet" (or "code exists" for a backfill). Check its report: tests exist, named
   with UC IDs, and fail for the right reason.
4. **Implement** the smallest code that makes those tests pass, package by package, following the
   conventions. Processing or Siril work: ask the `siril-expert` agent for the exact commands first.
   New user texts: add them in en, fr and es.
5. **Run** `/verify` (or at least `pnpm typecheck` and `pnpm test`); fix until green. Use the `fixer`
   agent for a failure you do not understand in two attempts.
6. **Review**: run the `reviewer` agent on the change; fix every `blocking` item. If a screen changed,
   run the end-to-end test that takes its screenshot, then the `ux-reviewer` agent; fix `blocking` items
   and list the `should` items for Aurélien.
7. **Spec**: if implementation taught something (a threshold, a limit, a new edge case), update the
   use case or add one now (`/spec-change`), so spec and code agree.
8. **Report** to Aurélien in French: use cases done, tests added, what he should try by hand
   (`pnpm app`, which night, what to look at), open points. Then suggest `/close-session`, or the next
   use cases of the same feature if time remains.

Never mark the feature `done` here: `/close-session` updates STATUS.md once `/verify` is green.
