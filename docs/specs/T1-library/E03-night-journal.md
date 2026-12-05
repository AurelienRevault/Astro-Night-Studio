# E03 Night journal and night page

---

## F03.1 Night list

**Goal**: see every night at a glance and find one quickly.
**Depends on**: F01.3
**Packages**: desktop, ui
**Principles**: P5

### UC03.1.1 One card per night
- **Given** a library with nights
- **When** the user opens *Nights*
- **Then** each night shows a thumbnail, the object, the date, the cumulated exposure (kept / total), the score in stars, and its processing state; newest first
- **Tests**: e2e (cards for the fixture library)

### UC03.1.2 Filter by object
- **Given** nights of several objects
- **When** the user picks an object in the filter
- **Then** only its nights are shown; the filter stays when coming back from a night page
- **Tests**: e2e

### UC03.1.3 Filter by score and instrument
- **Given** nights of several scores (and later several instruments)
- **When** the user sets a minimum score
- **Then** only nights with at least that score are shown; the instrument filter appears only when there is more than one instrument
- **Tests**: e2e

### UC03.1.4 Empty library
- **Given** no night yet
- **When** the app opens
- **Then** the list invites to drop frames, and explains where the library folder is
- **Tests**: e2e

---

## F03.2 Night page

**Goal**: everything about one night on one page.
**Depends on**: F07.3
**Packages**: desktop, ui

### UC03.2.1 Header and figures
- **Given** an analyzed night
- **When** the user opens it
- **Then** the page shows object, date, site, instrument, sessions, total and kept exposure (per session and for the night), score in stars with the exact value on hover, and the score criteria with their weight and value
- **Tests**: e2e

### UC03.2.2 Night not analyzed yet
- **Given** a night whose analysis is running or missing
- **When** the user opens it
- **Then** the page shows the progress, or a button to analyze; nothing is computed in the interface
- **Tests**: e2e

### UC03.2.3 Re-analyze
- **Given** an analyzed night
- **When** the user asks to analyze again (or to re-measure every frame)
- **Then** cached measurements are reused unless re-measuring is asked; the page updates when done
- **Tests**: unit (importer: analyze reuses measurements) · e2e

### UC03.2.4 Where the frames are
- **Given** a night
- **When** the user opens it
- **Then** the page shows the folder of the original frames, the one the user dropped or chose when adding the night (several if several were dropped; for a file dropped alone, its folder), with a button that shows the frames in the file explorer; the night's own folder in the library (the app's analysis) is shown apart, under its own label. Nights added before this was recorded show the folder that holds all their frames; nights whose frames are in the library show the library folder
- **Tests**: unit (importer: folders recorded at creation and kept in the frame list; fallback for older nights) · e2e

---

## F03.3 Quality over the night

**Goal**: see when the night degraded and why.
**Depends on**: F07.2
**Packages**: ui, i18n

### UC03.3.1 Quality curve
- **Given** an analyzed night
- **When** the night page shows the chart
- **Then** a smoothed 0–10 quality index per frame is drawn against local time, frame points discreet behind, coloured bands good / fair / poor with the verdict thresholds; a gap between sessions leaves a hole, never a line; the line is drawn smooth, not in steps: the smoothed index is averaged once more with Gaussian weights (sigma 1.5 min, or 1.5 frame intervals when frames are sparser) and drawn as a monotone cubic spline, which never goes beyond its points; only the drawing changes, verdicts and events stay those of the diagnostic
- **Tests**: e2e (screenshot of 2026-08-05 fixture) · unit (core: smoothing, gaps, curve drawing)

### UC03.3.2 Event markers and reading sentence
- **Given** events detected (moonrise/set, astronomical dusk/dawn, clouds, gaps)
- **When** the chart is shown
- **Then** each event has a marker; a sentence under the chart reads the curve (e.g. good until 23:10, then fast degradation: the Moon rises, 63 %)
- **Tests**: unit (i18n: summary rendering in en/fr/es) · e2e

### UC03.3.3 Hover details
- **Given** the chart
- **When** the user hovers a time
- **Then** the time, the index and what explains it (sky, noise, stars, Moon altitude) are shown
- **Tests**: e2e

### UC03.3.4 Detailed curves
- **Given** the chart
- **When** the user opens the details
- **Then** curves of sky background, noise, star count and Moon altitude are shown (FWHM and roundness after stacking)
- **Tests**: e2e

### UC03.3.5 Keep or reject a time range
- **Given** the chart
- **When** the user selects a time range and chooses keep or reject
- **Then** the selection is saved in `night.json`, the kept exposure and the expected gain are updated at once, and the next stack uses it
- **Tests**: unit (core: gain of a selection) · e2e
- **Depends on**: F08.2 for the effect on stacking

---

## F03.4 Free notes

**Depends on**: F03.2
**Packages**: importer, ui

### UC03.4.1 Write notes on a night
- **Given** a night page
- **When** the user types notes (weather, incidents)
- **Then** they are saved in `night.json` as the user types, and shown again on the next visit
- **Tests**: unit (importer: night.json round trip) · e2e

---

## F03.5 Processing state on the card

**Depends on**: F09.1
**Packages**: ui

### UC03.5.1 Show where the processing is
- **Given** nights at different processing stages
- **When** the list is shown
- **Then** each card shows not stacked / stacked / in progress (step reached) / final exported
- **Tests**: e2e
