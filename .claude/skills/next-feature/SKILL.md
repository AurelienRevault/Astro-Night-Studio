---
name: next-feature
description: Picks the next feature to build from docs/STATUS.md (first ready item of "Next up"), shows its use cases, dependencies and a short plan sized for one session. Use when Aurélien asks "prochaine fonctionnalité", "what's next", "on fait quoi", or at the start of a session.
argument-hint: "[F id to force a choice]"
---

# Next feature

1. Read `docs/STATUS.md`. If `$ARGUMENTS` names a feature, use it; otherwise take the first item of
   **Next up** whose dependencies (Depends column of its feature row) are all `done`. Skip items
   marked `blocked`. If an item is not a feature (an audit, a chore), it can be chosen too.
2. Read the feature in `docs/specs/` and the code it will touch (packages listed in **Packages**).
   Run `pnpm spec:coverage <F id>` to see which use cases already have tests.
3. If the feature is too big for one session (more than ~4 use cases, or several packages plus a
   new screen), propose the subset of use cases for this session and leave the rest for the next one.
4. Present to Aurélien, in French, briefly:
   - the feature, why it is next, its dependencies;
   - the use cases in scope (ID + one line each), and those already covered;
   - the plan: tests to write, files to create or change, open questions or decisions needed
     (e.g. a library to add, a threshold to choose) — ask them now with AskUserQuestion if they block;
   - the risk, if any (touches user files, needs Siril on the machine…).
5. Ask for the go, then continue with `/implement-feature <F id> [UC list]`.

Do not write code in this skill.
