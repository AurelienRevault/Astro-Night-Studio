# Architecture

## Packages

One pnpm repository. TypeScript everywhere except `packages/imaging` (Rust, called from Node through napi-rs).

| Package | Role | Depends on | State (05/12/2026) |
| --- | --- | --- | --- |
| `core` | Domain: diagnostic, score, sky (Moon, Sun), registration, site resolution. **No system access, no user-facing text.** Reusable in a future web version. | `instruments` | exists |
| `instruments` | Instrument profiles (Vespera 2), detection from the FITS header, per-profile thresholds. | — | exists |
| `catalog` | Built-in object catalog (Messier, NGC/IC subset), names in en/fr/es; later the framing reference (`framings.json`). | — | exists |
| `i18n` | Every user-facing text; locales in `src/locales`. | — | exists |
| `imaging` | Rust: FITS reading, frame measurements (sky, noise, stars, FWHM, elongation, star positions), later coverage map, thumbnails and instant previews. | — | exists |
| `importer` | Night inventory, headers, import plan, library (index, folders, copy), settings, sites, analysis file, thumbnails, developer CLI (`pnpm astro`). | `core`, `catalog`, `i18n`, `imaging`, `instruments` | exists |
| `engine-siril` | Siril script generation, `siril-cli` runs, progress parsing, error codes for the interface. | `core`, `instruments` | empty (README only) |
| `engine-tools` | GraXpert and StarNet command lines. | — | to create |
| `testkit` | Tests only: synthetic FITS frames and nights (scenarios: dark night, moonrise, clouds, sessions, TIFF only, macOS files), recorded external outputs in `fixtures/`. Never imported by app code. | `core` (dev: `importer`, `imaging`, `instruments`; `importer` has `testkit` as a dev dependency, a test-only cycle) | exists |
| `desktop` | Electron main process: library service, jobs, IPC handlers, file system. | all of the above | exists |
| `ui` | Vue 3 + Vite interface; talks only to `window.astro` (typed in `desktop/src/api.ts`). | `i18n`, `catalog` | exists |

Rules:

- `core` never imports `node:*`, never produces text: it returns data and codes; `i18n` turns them into text.
- The interface never touches the file system; every call goes through `AstroApi` (`desktop/src/api.ts`).
- Anything specific to an instrument lives in its profile, never in `if (vespera)` branches.
- Anything specific to Windows lives in the installation module (`E13`); the rest makes no assumption on paths.

## Data on disk

```
<library>\                          set in Settings (Aurélien: C:\Astro\Nuits)
  M31\2026-08-05\                   one folder per night: <Object>\<YYYY-MM-DD>[_2]
    lights\ lights_2\ lights_3\     frames, if copied or organized by hand
    process\                        Siril intermediates (purged after stacking)
    bilan_pp_light_.seq             registration report kept after the purge
    00_stack_original.fit           never modified        (planned names, E09)
    01_crop.fit … 10_…              one file per processing step
    final\                          exported images
    astro-night-studio\             the app's files for this night
      diagnostic.json               measurements per frame + diagnostic
      frames.json                   where the frames are, when kept elsewhere
      night.json                    night settings (site…)
      processing.json               processing tree (planned, E09)
      thumbnail.jpg
  stacks\M31\merge-2026-07-21+2026-08-09\   merged nights (planned, E06)
%APPDATA%\astro-night-studio\
  settings.json                     language, library folder, sites, default site, tool paths
  library.json                      library index (rebuilt from the library folder if lost)
C:\Astro\catalogues\                Gaia astrometry + SPCC catalogs (no accents in the path)
```

Existing nights written by hand use French names (`00_empile_original.fit`, `resultat_empile.fit`,
`Nuits`): the app reads them, but writes English names.

## External tools

| Tool | Used for | How |
| --- | --- | --- |
| Siril 1.4 (`siril-cli`) | stacking, plate solving, SPCC, crop, stretch, recomposition, export | `siril-cli -d <night folder> -s <script.ssf>`; output parsed line by line |
| GraXpert | background extraction, denoise, stretch | command line, or Siril's `GraXpert-AI.py` |
| StarNet 2 | star separation | `C:\Astro\StarNet2\bin\starnet2.exe`, or Siril's `StarNet.py` |

## Commands

```powershell
pnpm install
pnpm app              # build and open the app
pnpm app:dev          # interface served by Vite
pnpm test             # unit tests (vitest)
pnpm typecheck
pnpm test:e2e         # end-to-end tests (Playwright + Electron) — to set up, F15.2
pnpm spec:coverage    # use cases with / without tests
cd packages/imaging; cargo test --lib
pnpm astro night <folder> [--sample 15] [--remeasure] [--no-save] [--site lat,lon] [--lang fr]
```
