---
name: close-session
description: Ends a working session cleanly — checks that everything is green, updates docs/STATUS.md and docs/SESSIONS.md, reorders Next up, and proposes the commit. Use when Aurélien says "on s'arrête", "fin de session", "commit", or at the end of /implement-feature.
---

# Close the session

1. Run `/verify quick` (or `full` if a screen or Rust changed). If red: say what fails and ask whether
   to fix now or to close with the feature left `partial` and a note in **Known bugs and debts**.
2. Update `docs/STATUS.md`:
   - status of each feature touched: `done` only if all its use cases are implemented and tested
     (check with `pnpm spec:coverage <F id>`), else `partial` with the remaining use cases in Notes;
   - **Next up**: remove what is done, add follow-ups (remaining use cases, debts found), keep the
     order so that the first item is ready to start next time;
   - **Milestones** state if it changed; **Known bugs and debts** for anything found and not fixed;
   - "Last update" date.
3. Add an entry at the top of `docs/SESSIONS.md`: date and title; features and use cases done;
   tests added and results; decisions taken (also add them to `docs/product/decisions.md`); next.
4. If the repository is under git: show `git status`, propose a commit message in English
   (`feat(F05.4): sites screen — list, add, delete (UC05.4.1, UC05.4.4, UC05.4.5)`), and commit only
   after Aurélien's go. Never push without being asked.
5. Tell Aurélien in French, in 3–5 lines: what is done, what to test by hand, what is next.
