# Status

Last update: 2026-12-05 (F15.2 end-to-end harness, New site window UC05.2.2, frames folder UC03.2.4, smooth quality curve UC03.3.1).
Updated by `/close-session`. The Status column is read by `pnpm spec:coverage`.

**Statuses**: `done` all use cases work and are tested · `partial` some use cases work ·
`verify` probably done, to confirm against the use cases · `todo` · `blocked` (see notes) ·
`later` outside V1.

## Next up

Ordered queue: `/next-feature` takes the first item whose dependencies are `done`.
Each item fits in one short session; a larger feature is split by use case.

| # | Item | Why now |
| --- | --- | --- |
| 1 | Push and check the first CI run with the e2e step (UC14.3.2) | The e2e step has never run on `windows-latest`. |
| 2 | Audit the `verify` features and tag existing tests with UC IDs (also `importer/test/store.test.ts`: no UC IDs, temp folder and env variables not cleaned up) | Real coverage numbers before going on. |
| 3 | "Add a night" polish from the `ux-reviewer` (F01.2): singular/plural of the counts ("1 other files"), `.faint` contrast 4.3:1 on the dialog, a "Ready: …" verdict line, raw error messages, "(lights)" jargon | Small, screen already covered by e2e. |
| 4 | F13.1 External tools (UC13.1.1 Siril found) | The Siril engine needs `siril-cli`. |
| 5 | F08.1 Siril engine (UC08.1.1 → UC08.1.4) + UC15.2.2 fake engines | Foundation of stacking and processing. Recorded Siril logs go to `packages/testkit/fixtures/` (UC15.1.3). |
| 6 | F08.2 Stack a night | First image produced by the app. |
| 7 | F08.3 Disk space and purge | 250 GB per long night. |
| 8 | F08.4 Quality report | Reads existing `bilan_pp_light_.seq` too (24/06, 20/07); the 24/06 file is already a `testkit` fixture. |
| 9 | F09.1 Processing tree | Before any processing step. |

Quick wins that can be slotted in any time: F01.7 (TIFF import; `testkit` scenario "tiff-only" ready), F03.4 (notes), F05.4 (sites screen; UC05.4.2 + UC05.4.7 first, the online search UC05.4.8 after F13.3).

## Milestones

| Milestone | Content | State |
| --- | --- | --- |
| M1 Library | T1 except E02 and E06 | mostly done; sites screen, notes, TIFF import to do |
| M2 Stacking | E08, F13.1, F13.2 | not started |
| M3 Processing | E09, E10, E11 (F11.1–F11.3), E12 | not started |
| M4 V1 acceptance | E06, E13, F14.4, acceptance A1–A14 | not started |

## T1 Library

| ID | Feature | Status | Depends | Notes |
| --- | --- | --- | --- | --- |
| F01.1 | Drop frames and read their headers | verify | — | UC01.1.4 done and tested (macOS `._`, `.DS_Store`, previews ignored and counted apart); UC01.1.1–UC01.1.3 to tag in the audit |
| F01.2 | Import plan | partial | F01.1 | UC01.2.1 tested (sessions named, dialog never wider than the window); UC01.2.4 (several nights in one drop) and disk space display to check |
| F01.3 | Create the night where the frames are | done | F01.2 | tested in importer/library.test.ts |
| F01.4 | Copy the frames into the library | partial | F01.3 | UC01.4.3 resume of an interrupted copy to do |
| F01.5 | Duplicates | verify | F01.3 | the library finds nights holding the frames; plan and UI to check |
| F01.6 | Analyze while importing | verify | F01.3, F07.1 | |
| F01.7 | Import the instrument's stacked TIFF | todo | F01.2 | 17/07 case |
| F01.8 | Remove or ignore a night | done | F01.3 | |
| F02.1 | Study the Vespera 2 connection | later | — | |
| F02.2 | List the nights on the telescope | later | F02.1 | |
| F02.3 | Download nights in the background | later | F02.2 | |
| F03.1 | Night list | partial | F01.3 | object filter done; score/instrument filter and empty state to do |
| F03.2 | Night page | partial | F07.3 | UC03.2.4 done (folders the user chose, recorded at creation; older nights show the folder holding all their frames); UC03.2.1–UC03.2.3 to tag in the audit |
| F03.3 | Quality over the night | partial | F07.2 | UC03.3.1 curve drawn smooth (Gaussian average + monotone spline, `core/curve.ts`); UC03.3.4 detailed curves and UC03.3.5 range selection to do |
| F03.4 | Free notes | todo | F03.2 | |
| F03.5 | Processing state on the card | todo | F09.1 | |
| F04.1 | Built-in object catalog | done | — | |
| F04.2 | Catalog screen | done | F04.1 | |
| F04.3 | Object page | partial | F04.2 | UC04.3.2 waits for F06.1 |
| F05.1 | Sites in the settings | done | — | |
| F05.2 | Site at import | partial | F05.1 | UC05.2.2 done: "New site…" opens the New site window (same as the settings); UC05.2.1 proposed site from the header position to check |
| F05.3 | Change a night's site | verify | F05.1 | done in the CLI; night page to check |
| F05.4 | Sites screen | todo | F05.1 | UC05.4.2 search by country and address (also in the New site window of the import), UC05.4.7 offline country lists (GeoNames), UC05.4.8 precise address online (Nominatim, needs F13.3) |
| F05.5 | Site page | todo | F05.4 | |
| F06.1 | Merge proposal with expected gain | todo | F07.2 | |
| F06.2 | Keep part of a night | todo | F06.1 | |
| F06.3 | Merged stack | todo | F06.1, F08.2 | |

## T2 Quality

| ID | Feature | Status | Depends | Notes |
| --- | --- | --- | --- | --- |
| F07.1 | Frame measurements | done | — | Rust + TypeScript fallback |
| F07.2 | Frame quality and night events | done | F07.1 | |
| F07.3 | Night score | partial | F07.2 | UC07.3.4 thresholds to recalibrate (05/08 scored 5.2, hand 2.5) |
| F07.4 | Analysis file | done | F07.2 | |
| F07.5 | Validate the score against the stack | todo | F08.2, F08.4 | |
| F08.1 | Siril engine | todo | F13.1 | |
| F08.2 | Stack a night | todo | F08.1 | noise-weighting option of Siril 1.4 to check; give Siril only the frames of the inventory, never a `*.fits` pattern (macOS `._` files) |
| F08.3 | Disk space and purge | todo | F08.2 | |
| F08.4 | Quality report | todo | F08.2 | |
| F08.5 | Coverage map | todo | F08.4 | `core/registration.ts` already aligns frames from star positions |
| F08.6 | Restack with the best frames | todo | F08.2, F08.4 | |

## T3 Processing

| ID | Feature | Status | Depends | Notes |
| --- | --- | --- | --- | --- |
| F09.1 | Processing tree | todo | F08.2 | |
| F09.2 | Step runner | todo | F09.1, F08.1 | |
| F09.3 | Step timeline and branches | todo | F09.1 | |
| F09.4 | Do everything | todo | F09.2, E10, F11.2 | |
| F09.5 | Variants and instant previews | todo | F09.2, F14.7 | |
| F10.1 | Plate solving | todo | F09.2, F13.2 | |
| F10.2 | Background extraction | todo | F09.2, F11.2 | size threshold to define |
| F10.3 | Colour calibration | todo | F10.1 | exact IMX585 SPCC name; dual-band values unknown |
| F10.4 | Denoise | todo | F10.3 | GraXpert command line to check |
| F10.5 | Stretch | todo | F10.4, F09.5 | |
| F10.6 | Star separation | todo | F10.5 | |
| F10.7 | Object enhancement | todo | F10.6 | |
| F10.8 | Star recomposition | todo | F10.7 | |
| F11.1 | Framing reference | todo | F04.1 | |
| F11.2 | Usual, optimized or free framing | todo | F11.1, F10.1, F08.5 | |
| F11.3 | Pointing advice for the next session | todo | F11.2 | |
| F11.4 | Framing reference builder | later | — | separate tool |
| F12.1 | Final image screen | todo | F10.8 | |
| F12.2 | Export | todo | F12.1 | |

## T4 Environment

| ID | Feature | Status | Depends | Notes |
| --- | --- | --- | --- | --- |
| F13.1 | External tools | todo | — | |
| F13.2 | Catalogs and paths | todo | F13.1 | catalogs already in `C:\Astro\catalogues` on Aurélien's PC |
| F13.3 | Network access through the firewall | todo | F13.1 | |
| F13.4 | Disk space | todo | — | |
| F13.5 | First launch | todo | F13.1, F05.4 | |
| F13.6 | Installation screen | todo | F13.1 | |

## T5 Platform

| ID | Feature | Status | Depends | Notes |
| --- | --- | --- | --- | --- |
| F14.1 | Languages | partial | — | UC14.1.3: some errors reach the UI as technical English messages (e.g. disk space) |
| F14.2 | Instrument profiles | verify | — | UC14.2.2 generic profile to check |
| F14.3 | Source control and CI | partial | — | UC14.3.1 done (GitHub, `main`); UC14.3.2 `.github/workflows/ci.yml` with the e2e step (added 2026-12-05, not yet run on CI; screenshots as `e2e-screenshots` artifact), first run without it green on 2026-12-05; spec coverage runs without `--check` until tests carry UC IDs |
| F14.4 | Installer and updates | todo | F13.1 | |
| F14.5 | Local HTTP / WebSocket API | later | — | |
| F14.6 | Library index in SQLite | later | — | `library.json` for now |
| F14.7 | Rust previews and thumbnails | todo | F07.1 | |
| F15.1 | Synthetic fixtures | done | — | `packages/testkit`: `fitsFrame`, `writeNight` (dark night, moonrise, clouds, three sessions, TIFF only, macOS files), recorded fixtures |
| F15.2 | End-to-end harness | partial | F15.1 | UC15.2.1 and UC15.2.3 done (`e2e/fixtures.ts`, `pnpm test:e2e`, Electron profile in `ASTRO_CONFIG_DIR`); UC15.2.2 fake engines comes with F08.1 |
| F15.3 | Acceptance suite on the real nights | todo | F15.2 | |
| F15.4 | Traceability | done | — | `pnpm spec:coverage` |
| F16.1 | Other instruments | later | — | |
| F16.2 | macOS and Linux | later | — | |
| F16.3 | Cloud version | later | — | |
| F16.4 | Remote telescope control | later | — | |
| F16.5 | Night planning | later | — | |
| F16.6 | Mosaics | later | — | |
| F16.7 | Deconvolution, local retouching, masks | later | — | |
| F16.8 | MCP server | later | — | |

## Known bugs and debts

| Date | Item | Feature |
| --- | --- | --- |
| 2026-11-29 | Score thresholds to recalibrate on all frames (05/08: 5.2 vs 2.5 by hand) | F07.3 |
| 2026-12-05 | `pnpm build:imaging` regenerates `packages/imaging/index.js` and `index.d.ts` without their SPDX header: run `license:headers` after `napi build` | F14.3 |
| 2026-12-05 | Existing tests do not carry UC IDs yet: coverage shows 0 until the audit (Next up #4) | F15.4 |
| 2026-12-05 | One e2e run had two tests fail with "Target page closed" (app closed during `addNight`); not reproduced in 5 full runs since | F15.2 |
| 2026-12-05 | "Add a night": the date and folder shown use the default site's time zone; another site in another zone may give another evening date at creation | F05.2 |
| 2026-12-05 | New site window: time zone is free text (checked, not a list); elevation not validated (bad value saved as 0) | F05.1 |
| 2026-12-05 | Quality chart: the hover dot sits on the median value, the drawn curve is averaged once more: both can differ slightly | F03.3 |
