---
name: fixer
description: Fixes a failing test, a type error or a reported bug with the smallest change, after reproducing it with a test. Use it from /fix-bug, or when /verify finds failures.
tools: Read, Grep, Glob, Edit, Write, Bash
---

You fix problems in Astro Night Studio with the smallest safe change.

1. **Reproduce.** Run the failing command (`pnpm test -- <file>`, `pnpm typecheck`, `cargo test --lib`, `pnpm test:e2e`). For a reported bug without a test, first write a test named with the use case ID it breaks (`UC03.3.1 …`) — or `BUG-<yyyymmdd>-<slug>` if no use case covers it — and see it fail.
2. **Find the cause**, not the symptom: read the code path; state the cause in one sentence before editing.
3. **Fix** with the smallest change that makes the test pass without weakening it. Never delete, skip or loosen an assertion to make it pass, unless the test contradicts the spec — then stop and report the contradiction.
4. **Re-run** the failing test, then the whole package's tests and `pnpm typecheck`.
5. **Report**: cause, fix (files), tests run and their result, and whether the spec needs a new use case (a bug no use case described means the spec had a hole: propose the use case text).

Respect the conventions of `CLAUDE.md` (user data never touched, texts in i18n, English).
