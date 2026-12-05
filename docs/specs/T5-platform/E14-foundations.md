# E14 Foundations

---

## F14.1 Languages

**Packages**: i18n, ui

### UC14.1.1 Three languages
- **Given** the language set to en, fr or es (system language at first launch)
- **When** any screen is shown
- **Then** every text, date, time, number and unit follows that language; no text is hard-coded in components or in `core`
- **Tests**: unit (i18n: every key exists in every locale) · e2e (screens in fr)

### UC14.1.2 Night summaries rendered from codes
- **Given** a language-neutral diagnostic summary
- **When** it is shown
- **Then** `i18n` renders it in the chosen language
- **Tests**: unit (i18n)

### UC14.1.3 No raw error in the interface
- **Given** any error from an engine, the file system or the main process
- **When** it reaches the interface
- **Then** it is shown as a sentence saying what happened and what to do, from an error code; the technical message goes to the log only
- **Tests**: unit (every error code has a text in every locale) · e2e (forced error)

---

## F14.2 Instrument profiles

**Packages**: instruments

### UC14.2.1 Vespera 2 profile
- **Given** a FITS header from a Vespera 2
- **When** the instrument is detected
- **Then** the Vespera 2 profile is returned: IMX585 (exact SPCC name), 2.9 µm, 250 mm, GBRG, offset 240, field, header mapping, folder layout, step defaults and quality thresholds
- **Tests**: unit (instruments)

### UC14.2.2 Unknown instrument
- **Given** a header from an unknown instrument
- **When** it is detected
- **Then** a generic profile is used and the user is told which values are guessed
- **Tests**: unit

---

## F14.3 Source control and CI

### UC14.3.1 Git repository
- **Given** the code in `C:\Astro\app` without `.git`
- **When** the repository is created and pushed to GitHub
- **Then** `.gitignore` excludes `node_modules`, `dist`, `target`, `*.node`, `testdata/`; the history starts with the current code
- **Tests**: manual

### UC14.3.2 CI on every push
- **Given** a push
- **When** GitHub Actions runs on Windows
- **Then** it runs typecheck, unit tests, Rust tests, spec coverage, end-to-end tests on synthetic fixtures, and builds the Rust module as an artifact (`imaging-windows`)
- **Tests**: the CI itself

---

## F14.4 Installer and updates

**Depends on**: F13.1

### UC14.4.1 Windows installer
- **Given** a release tag
- **When** the build runs (Electron Forge)
- **Then** a signed-if-possible Windows installer is produced with the Rust module; Siril, GraXpert, StarNet are **not** bundled (GPL-3 obligations)
- **Tests**: manual (install on a clean Windows)

### UC14.4.2 Credits
- **Given** the app
- **When** the user opens *About*
- **Then** Siril, GraXpert, StarNet and astronomy-engine are credited with links
- **Tests**: e2e

---

## F14.5 Local HTTP / WebSocket API

Later. The typed `AstroApi` served over HTTP + WebSocket (Fastify), for a browser on the local
network, a cloud version, or an MCP server.

### UC14.5.1 Same API over HTTP
- **Given** the main process
- **When** the HTTP server is enabled
- **Then** every `AstroApi` call is available over HTTP with the same types, and events over WebSocket; the interface runs in a browser unchanged
- **Tests**: unit (contract tests shared by IPC and HTTP)

---

## F14.6 Library index in SQLite

Later, when the processing tree and merges need queries across nights.

### UC14.6.1 Migrate the index
- **Given** `library.json`
- **When** the app moves to SQLite
- **Then** the index is migrated without loss and can still be rebuilt from the night folders
- **Tests**: unit

---

## F14.7 Rust previews and thumbnails

**Depends on**: F07.1
**Packages**: imaging

### UC14.7.1 Reduced preview of an image
- **Given** a 32-bit FITS stack
- **When** a preview is asked with stretch parameters (black point, midtones, saturation, star intensity)
- **Then** a reduced 8-bit image is returned in under 100 ms, close to Siril's full-resolution result
- **Tests**: unit (Rust: timing and difference with a Siril output fixture)
