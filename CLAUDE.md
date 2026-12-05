# Astro Night Studio — instructions for Claude Code

Desktop app (Electron + TypeScript + Vue 3, Rust module) to manage and process smart telescope
nights; drives Siril, GraXpert and StarNet. Owner: Aurélien (writes in French; answer him in
French, but everything in the repository stays in English).

## Read first

- `docs/STATUS.md` — what is done, what is next. **The only place where status is written.**
- `docs/specs/` — themes → epics → features (`F07.3`) → use cases (`UC07.3.2`) with acceptance criteria.
- `docs/testing/strategy.md` — test levels, naming, fixtures, Definition of Done.
- `docs/reference/architecture.md` — packages, data on disk, commands.

## Workflow

Work in short sessions, one feature or a few use cases at a time:
`/next-feature` → `/implement-feature <F id>` → `/verify` → `/close-session`.
`/project-status` for a summary, `/spec-change` when the spec must change, `/fix-bug` for a bug.
Agents in `.claude/agents/`: `test-writer`, `reviewer`, `fixer`, `siril-expert`, `ux-reviewer`.

Do not start code that no use case describes: add or change the use case first (`/spec-change`).

## Conventions (non-negotiable)

- English everywhere in the repository: identifiers, enum values, JSON keys, CLI, comments, logs, technical errors, file names, commits, docs.
- User-facing texts only in `packages/i18n` (and `packages/ui/src/i18n.ts`), always en + fr + es. Code produces data and codes.
- `core` has no system access (`node:*`) and no text.
- The interface talks only to `window.astro` (`packages/desktop/src/api.ts`).
- Never modify, move or delete the user's frames or `00_stack_original.fit`; never overwrite a processing output; the app only deletes its own files (`astro-night-studio/`, `process/`).
- No path with accents or spaces is ever passed to Siril.
- License: AGPL-3.0-or-later. Every new source file starts with the SPDX header described in `CONTRIBUTING.md` (`pnpm license:headers` adds missing ones). Never copy code from Siril, GraXpert, StarNet or any other project into the repository: they are run as separate programs.
- Instrument-specific values live in the instrument profile; Windows-specific code lives in the installation module.
- Tests carry the use case ID in their name (`it("UC07.2.4 …")`); tests write only in temp folders, never in `C:\Astro\Nuits`.

## Commands

```powershell
pnpm install
pnpm typecheck
pnpm test                       # vitest
cd packages/imaging; cargo test --lib
pnpm spec:coverage [F07.2] [--check]
pnpm app                        # build and open the app
pnpm astro night <folder>       # developer CLI
```

The machine is Windows (PowerShell). Real test nights: `C:\Astro\Nuits\M31\` (read-only for tests).
