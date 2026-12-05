---
name: verify
description: Runs every check of the project — typecheck, unit tests, Rust tests, end-to-end tests, spec coverage — and reports failures grouped by use case. Use before closing a session, after a change, or when Aurélien asks "tout passe ?", "lance les tests".
argument-hint: "[quick | full | acceptance]"
---

# Verify

Mode from `$ARGUMENTS`: `quick` (typecheck + unit only), `full` (default), `acceptance`.

Run in order, from the repository root, and keep going after a failure to get the full picture:

1. `pnpm typecheck`
2. `pnpm test`
3. `cargo test --lib` in `packages/imaging` — only in `full`/`acceptance`, and only if `packages/imaging` changed or Rust is installed (skip with a note otherwise).
4. `pnpm test:e2e` — only if the script exists in `package.json` (F15.2); in `full`/`acceptance`.
5. `pnpm test:acceptance` — only in `acceptance` mode and if `ASTRO_DATASET` is set; warn that it reads real nights (read-only) and can take long.
6. `pnpm spec:coverage --check`

Report in French, short:
- one line per check: passed / failed / skipped (why), with the time;
- failures grouped by use case ID (from the test names), with the first assertion message;
- coverage: use cases tested / total, and any ID used in tests or docs that does not exist;
- the verdict: **green** (ready to close the session) or **red** (what to fix first). Offer the `fixer` agent for red items.

Do not change code in this skill.
