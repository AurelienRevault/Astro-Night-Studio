---
name: fix-bug
description: Handles a bug report from Aurélien or a failing check — reproduces it with a test named after the broken use case, fixes it with the fixer agent, reviews, and records it. Use when Aurélien says "bug", "ça ne marche pas", "erreur", or describes something wrong in the app.
argument-hint: "<description of the bug>"
---

# Fix a bug

Report: `$ARGUMENTS`.

1. **Understand**: what Aurélien did, what he expected, what happened (screen, night, message, log).
   Ask for the missing piece only if it blocks reproduction (e.g. which night). Logs of the app are in
   its data folder; Siril logs in the night's `astro-night-studio/`.
2. **Locate the use case** it breaks (`grep -rn` in `docs/specs`). No use case describes the expected
   behaviour → the spec has a hole: write the use case first with `/spec-change`.
3. **Fix**: delegate to the `fixer` agent with the report and the use case ID. It writes a failing test
   named with the ID, finds the cause, fixes, re-runs.
4. **Review**: `reviewer` agent on the change; fix `blocking` items. Then `/verify quick`.
5. **Record**: if the bug is not fully fixed, add it to **Known bugs and debts** in `docs/STATUS.md`;
   if fixed, mention it in the session entry at `/close-session`.
6. Tell Aurélien in French: cause in one sentence, what changed, how to check it in the app.

Never "fix" by touching the user's frames or by deleting data; never silence an error without a code and a text.
