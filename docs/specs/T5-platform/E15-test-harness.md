# E15 Test harness

The tests that let short sessions move fast without breaking what works. Strategy and
conventions: [testing/strategy.md](../../testing/strategy.md).

---

## F15.1 Synthetic fixtures

**Goal**: unit and end-to-end tests that run anywhere, without the real nights.
**Packages**: new `packages/testkit`

### UC15.1.1 Synthetic FITS frames
- **Given** parameters (size, Bayer GBRG, offset, sky level, noise, list of stars with flux and FWHM, time, temperature, header fields)
- **When** the generator runs
- **Then** it writes a valid FITS frame with a Vespera-like header; measuring it gives back the parameters within tolerance
- **Tests**: unit (testkit round trip with `imaging` and the fallback)

### UC15.1.2 Synthetic nights
- **Given** a scenario (dark night; rising Moon; clouds from 23:40 to 0:35 UTC; three sessions; TIFF only; macOS `._` files)
- **When** the generator runs
- **Then** it writes a small night (tens of 256 × 144 frames, one every 3 min) reproducing the scenario, in a temporary folder, with its site in the header and the expected events (sessions, clouds, moonrise) returned to the test
- **Tests**: unit (the diagnostic finds the scenario's events; the macOS scenario is analyzed by the UC01.1.4 test)

### UC15.1.3 Recorded external outputs
- **Given** real Siril logs, `.seq` files, `get -a` outputs and FITS headers
- **When** tests need them
- **Then** they are stored as small text fixtures under `packages/testkit/fixtures/`, named after their night, never full images, with instrument serial numbers replaced by zeros
- **Tests**: unit (the fixtures are read by the parsers)

---

## F15.2 End-to-end harness

**Depends on**: F15.1
**Packages**: new `e2e/` folder at the repository root

### UC15.2.1 Drive the real app
- **Given** `pnpm test:e2e`
- **When** Playwright launches the built Electron app with a temporary settings folder and a synthetic library
- **Then** tests can click, drop files (through the API), read the screens, take screenshots, and the app is closed and the temp folders removed after each test
- **Tests**: e2e (a smoke test: the night list shows the synthetic nights)

**Notes**: `ASTRO_CONFIG_DIR` also moves Electron's own profile (caches, local storage) into
`<config>/electron`, so a run never writes in the user's app data. Playwright's `trace` and
`screenshot` options do not apply to Electron: the `app` fixture (`e2e/fixtures.ts`) keeps a trace
and a screenshot of failed tests in `test-results/`. Synthetic nights are added through
`window.astro` (inspect + create); the file dialog is stubbed in the main process.

### UC15.2.2 Fake engines
- **Given** `ASTRO_FAKE_ENGINES=1`
- **When** the app runs a Siril, GraXpert or StarNet step
- **Then** a fake engine replays a recorded log and writes a small output file, so the processing screens can be tested without the tools
- **Tests**: e2e

### UC15.2.3 Screenshots for review
- **Given** an e2e run
- **When** a test marks a screen as reviewable
- **Then** its screenshot is saved under `e2e/screenshots/<UC id>.png` for the `ux-reviewer` agent and for Aurélien
- **Tests**: —

---

## F15.3 Acceptance suite on the real nights

**Depends on**: F15.2

### UC15.3.1 Opt-in run
- **Given** `ASTRO_DATASET=C:\Astro\Nuits` and the tools installed
- **When** `pnpm test:acceptance` runs
- **Then** the acceptance tests of [test-dataset-m31.md](../../reference/test-dataset-m31.md#expected-results-v1-acceptance) run on copies or read-only references of the real nights, never modifying them; without the variable they are skipped with a message
- **Tests**: acceptance

---

## F15.4 Traceability

**Packages**: `scripts/spec-coverage.mjs`

### UC15.4.1 Use cases with and without tests
- **Given** the spec files and the test files
- **When** `pnpm spec:coverage` runs
- **Then** it lists, per feature, the use cases found in tests and those not yet covered, and reports test IDs that do not exist in the specs
- **Tests**: run in CI (non-blocking at first)
