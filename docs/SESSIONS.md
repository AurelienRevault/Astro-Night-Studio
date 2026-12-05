# Sessions

One entry per working session, newest first. Written by `/close-session`.
Format: date · what was done (features and use cases) · tests · decisions · next.

## 2026-12-05 — F15.1 Synthetic fixtures, UC01.1.4 macOS files

- First CI run on `main` green, `imaging-windows` artifact published (UC14.3.2, without e2e).
- F15.1 done: new package `packages/testkit`.
  - UC15.1.1: `fitsFrame` / `writeFrame` write 16-bit Vespera-like frames, seeded noise and Gaussian stars.
  - UC15.1.2: `writeNight` scenarios (dark night, moonrise, clouds 23:40–00:35 UTC, three sessions, TIFF only, macOS files).
  - UC15.1.3: real fixtures, the `.seq` of 24/06 and a FITS header of 09/08 with the serial zeroed.
  - The duplicated `fakeFrame` helpers of the importer tests now use `testkit`; the importer exports `measureFramesFallback`.
- UC01.1.4 done: one rule `isFrameFile` for the night inventory, dropped files and the import plan.
  macOS `._` files, `.DS_Store` and previews are left aside and counted apart (`ignoredFiles`),
  shown as a note on "Add a night" (en/fr/es). Before, one `._` file made the analysis fail.
- Tests: 22 new (18 testkit, 4 UC01.1.4), 61 Vitest green, typecheck green; each failed before the code.
  The measured sky, noise, star count, FWHM and positions match the synthetic values, native and fallback.
- Reviewer: no blocking item; the "should" items were fixed. Not done: `ux-reviewer` on the new note (no e2e screenshot yet).
- Decisions: see `docs/product/decisions.md` (synthetic frame conventions, fixture redaction).
- Next: F15.2 end-to-end harness.

## 2026-12-05 — F14.3 Source control and CI

- UC14.3.1 done: the code is on GitHub (`main`), `.gitignore` as specified.
- UC14.3.2 partial: `.github/workflows/ci.yml` on `windows-latest`, every push and pull request:
  typecheck, Rust module build, unit tests, Rust tests, spec coverage, `imaging-windows` artifact.
  Read-only token; runs on `main` are never cancelled. End-to-end step comes with F15.2.
- Tests: all CI commands run locally, green (39 Vitest, 2 Rust). The CI itself not run yet.
- Debt: `pnpm build:imaging` drops the SPDX headers of `packages/imaging/index.js` and `index.d.ts`.
- Next: check the first CI run, then F15.1 synthetic fixtures.

## 2026-12-05 — Specifications and development process

- Created `docs/`: vision, decisions, architecture, Siril protocol, M31 test dataset, specifications
  (5 themes, 16 epics, 82 features, 169 use cases), STATUS, test strategy.
- Added `scripts/spec-coverage.mjs` (`pnpm spec:coverage`), Claude Code agents and skills in `.claude/`, `CLAUDE.md`.
- Tests: none run (no change to the app code).
- Next: Next up #1 (git and CI).

## 2026-11-30 — Batch 2: desktop app

- Electron + Vue app: night list with object filter, night page (quality chart, score criteria),
  adding a night by drag and drop (frames referenced where they are, optional copy), catalog and
  object pages with pictures from the user's images, settings (library folder, sites, ignored nights).
- Decision: every night has its folder in the library; `astro-night-studio/` subfolder.

## 2026-11-29 — Batch 1: domain and importer

- Vespera 2 profile, object catalog (en/fr/es names), FITS headers, night inventory, import plan.
- Frame measurements in Rust (1186 frames measured) + TypeScript fallback.
- Night diagnostic: per-frame index, transparency, Moon, dawn, gaps, score out of 10 and in stars,
  language-neutral summary rendered in en/fr/es.
- Observing sites, `diagnostic.json`, developer command line `pnpm astro`.
