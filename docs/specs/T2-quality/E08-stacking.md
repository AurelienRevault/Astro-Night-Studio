# E08 Stacking and quality report

Stacking runs Siril in the background (`siril-cli`). The manual reference is
[Vespera2_Preprocessing.ssf](../../reference/Vespera2_Preprocessing.ssf).

---

## F08.1 Siril engine

**Goal**: run any Siril script from the app, follow its progress and turn its errors into codes.
**Depends on**: F13.1 (Siril found), or a Siril path in the settings
**Packages**: engine-siril, desktop

### UC08.1.1 Generate a script
- **Given** a step description (commands and parameters from the profile)
- **When** the engine builds the script
- **Then** it is a `.ssf` file starting with `requires`, using only paths without accents or spaces (refusing otherwise with a code), written in the night's `astro-night-studio/scripts/`
- **Tests**: unit (engine-siril: snapshot of generated scripts)

### UC08.1.2 Run and report progress
- **Given** a script and a night folder
- **When** it runs with `siril-cli -d <folder> -s <script>`
- **Then** output lines are parsed into progress events (stage, done / total, e.g. registration 84 / 153) sent to the interface
- **Tests**: unit (engine-siril: parser on recorded Siril logs) · integration (fake `siril-cli` script printing a recorded log)

### UC08.1.3 Cancel
- **Given** a running script
- **When** the user cancels
- **Then** the process is stopped, partial outputs are removed, the night returns to its previous state
- **Tests**: integration (fake siril-cli)

### UC08.1.4 Errors become codes
- **Given** Siril output with a known failure (no image, libcurl error 28, catalog not available, no stars found, file unreadable…)
- **When** the run ends
- **Then** the engine returns an error code with data (never raw text to the user); `i18n` renders what happened and what to do; the raw log is kept for support
- **Tests**: unit (engine-siril: error table on recorded logs)

---

## F08.2 Stack a night

**Depends on**: F08.1, F07.2
**Packages**: engine-siril, core, desktop, ui
**Principles**: P1, P4, P6

### UC08.2.1 Stack all kept frames
- **Given** an analyzed night (frames referenced or copied, one or more sessions)
- **When** the user clicks *Stack*
- **Then** frames rejected by the diagnostic (and by a user time selection) are left out; frames are linked from where they are; Siril runs `link`, `calibrate -debayer`, `register -2pass`, `seqapplyreg` (never `-framing=min`), `stack rej w 3 3 -norm=addscale -output_norm -rgb_equal -32b` weighted by noise; the result is `00_stack_original.fit`, read-only
- **Tests**: unit (engine-siril: script and frame list) · acceptance (2026-07-20, 239 frames)

### UC08.2.2 More than 2000 frames
- **Given** a night above 2000 frames
- **When** it is stacked on Windows
- **Then** frames are processed in batches so the open-file limit is never hit
- **Tests**: unit (engine-siril: batching plan)

### UC08.2.3 Best frames only
- **Given** a night
- **When** the user chooses *Best frames only*
- **Then** the stack keeps the frames above the quality threshold of the profile (e.g. roundness filter `-filter-round=60%`)
- **Tests**: unit (engine-siril)

**Notes**: the exact Siril 1.4 option for noise weighting must be checked (open technical point).

---

## F08.3 Disk space and purge

**Depends on**: F08.2
**Packages**: engine-siril, desktop

### UC08.3.1 Check space before stacking
- **Given** a night of N frames (Vespera 2: ~210 MB per frame in `process`)
- **When** stacking is asked
- **Then** if free space is too small, stacking does not start and the user sees space needed / free, and which `process` folders could be purged
- **Tests**: unit (free space stubbed)

### UC08.3.2 Purge after a successful stack
- **Given** a successful stack
- **When** the quality report has been read
- **Then** `process/` is deleted, `pp_light_.seq` is kept as `bilan_pp_light_.seq`
- **Tests**: unit (engine-siril: purge on a fixture folder) · acceptance

---

## F08.4 Quality report

**Depends on**: F08.2 (or an existing `bilan_pp_light_.seq`)
**Packages**: core, engine-siril, ui, i18n

### UC08.4.1 Read the registration report
- **Given** a `.seq` file (from a new stack, or `bilan_pp_light_.seq` already present: 24/06, 20/07)
- **When** the report is computed
- **Then** FWHM, weighted FWHM, roundness, star count and registration matrix of each frame are read
- **Tests**: unit (core: `.seq` parser on the real 24/06 file copied as fixture) · acceptance

### UC08.4.2 Verdicts
- **Given** the report
- **When** verdicts are computed
- **Then** median roundness (good ≥ 0.85, fair 0.80–0.85, poor < 0.80), median FWHM (≤ 3.0 px, 3.0–3.8, > 3.8), rejected frames (≤ 15 %, 15–30 %, > 30 %) and field rotation and drift (information) are shown with one sentence and the advised action; thresholds from the profile
- **Tests**: unit (core)

### UC08.4.3 Automatic diagnostics
- **Given** per-frame curves
- **When** the report is computed
- **Then** these are reported with explanation and action: low stable roundness (wind, vibrations, optics); decreasing roundness (wind rising, dew); FWHM rising > 0.25 px (dew, focus drift); star count dropping > 20 % (cloud veil); rotation > 10° (corners to crop); poorly covered area
- **Tests**: unit (core, one fixture per diagnostic)

### UC08.4.4 Compare with the object's other nights
- **Given** several stacked nights of one object
- **When** the report is shown
- **Then** the night's values are placed among the object's other nights
- **Tests**: e2e

---

## F08.5 Coverage map

**Depends on**: F08.4
**Packages**: imaging, core, ui

### UC08.5.1 Frames per pixel
- **Given** the registration matrices of the kept frames
- **When** the coverage map is computed
- **Then** each pixel of the stack knows how many frames cover it; the map is shown on the report; the largest rectangle covered by at least 70 % of the frames is proposed for cropping
- **Tests**: unit (core or imaging: synthetic shifts and rotations)

---

## F08.6 Restack with the best frames

**Depends on**: F08.2, F08.4

### UC08.6.1 Two reports side by side
- **Given** a night with a poor report
- **When** the user accepts *Keep the best frames*
- **Then** a second stack is made with the filter; both reports are shown side by side; the user picks the one to keep (the other stays as a branch)
- **Tests**: e2e (fake engine)
