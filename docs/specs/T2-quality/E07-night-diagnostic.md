# E07 Night diagnostic

Computed without stacking: first on a sample of frames spread over the night, then on every frame
in the background. Method validated by hand on the M31 nights
([test-dataset-m31.md](../../reference/test-dataset-m31.md)).

---

## F07.1 Frame measurements

**Goal**: measure every frame fast enough to analyze 1000+ frames in the background.
**Depends on**: —
**Packages**: imaging (Rust), importer (TypeScript fallback)

### UC07.1.1 Measure a frame
- **Given** a Vespera 2 FITS frame (GBRG, offset 240)
- **When** it is measured
- **Then** the result gives sky background (median of green pixels in the 4 corners), noise (MAD of green pixels after subtracting a smoothed background), star count (local maxima > 10 σ), median FWHM and elongation (hot pixels excluded), and the brightest star positions
- **Tests**: unit (Rust: `cargo test` on synthetic frames with known stars and noise) · unit (importer: fallback on the same synthetic frames)

### UC07.1.2 Same results without the Rust module
- **Given** the Rust module is missing (or `ASTRO_FORCE_FALLBACK=1`)
- **When** frames are measured
- **Then** the TypeScript version gives the same values within tolerance, about 20 times slower, and the user is told once
- **Tests**: unit (importer: Rust vs fallback on the same fixtures)

### UC07.1.3 Parallel measurement
- **Given** a night of 1186 frames
- **When** it is analyzed with the Rust module
- **Then** every core is used and progress events report frames done / total
- **Tests**: acceptance (2026-08-09, time logged)

---

## F07.2 Frame quality and night events

**Depends on**: F07.1
**Packages**: core

### UC07.2.1 Quality index per frame
- **Given** measured frames and a site
- **When** the diagnostic is computed
- **Then** each frame gets a 0–10 index (sky, noise, stars — same components as the score except duration), a smoothed index, a transparency (1 = clear, < 0.6 = cloud veil), a weight ∝ 1/noise², Moon and Sun altitude, and a verdict
- **Tests**: unit (core: diagnose)

### UC07.2.2 Extend a sample to the whole night
- **Given** only a sample of frames measured
- **When** the diagnostic is computed
- **Then** every frame gets an estimated quality from its neighbours, marked as estimated
- **Tests**: unit (core: diagnose — "extends the quality of a sample")

### UC07.2.3 Detect a rising Moon
- **Given** a sky brightening progressively while the Moon rises (04/08)
- **When** the diagnostic is computed
- **Then** a `moonrise` event with illumination is reported and the degradation cause is `moonrise` / `moon-climbing`, not clouds
- **Tests**: unit (core: "does not mistake a brighter sky for clouds") · acceptance (2026-08-04)

### UC07.2.4 Detect clouds
- **Given** stars dropping far more than the sky brightening explains (05/08, 23:40–0:35)
- **When** the diagnostic is computed
- **Then** a `clouds` event covers that interval; isolated cloudy frames are dropped and close runs merged
- **Tests**: unit (core: "detects clouds", cloudIntervals) · acceptance (2026-08-05)

### UC07.2.5 Detect gaps and dawn
- **Given** two sessions separated by an interruption, and frames after astronomical dawn
- **When** the diagnostic is computed
- **Then** `gap` (with the resumed session) and `astronomical-dawn` events are reported
- **Tests**: unit (core)

---

## F07.3 Night score

**Depends on**: F07.2
**Packages**: core, instruments, i18n

### UC07.3.1 Compute the score
- **Given** a diagnostic
- **When** the score is computed
- **Then** depth 60 % (10 × √(equivalent dark-sky duration / 3 h), kept frames only), sharpness 25 % (median FWHM: 10 at ≤ 5.5″, 0 at ≥ 8.5″), tracking 10 % (median elongation: 10 at ≤ 0.15, 0 at ≥ 0.35), sensor 5 % (10 up to 20 °C, −0.6 per degree above); an unmeasured criterion is dropped and its weight shared; thresholds come from the instrument profile; the kept-frames ratio is shown but not scored
- **Tests**: unit (core: "weighs the criteria and shares the weight of the unmeasured ones")

### UC07.3.2 Ranking of the M31 nights
- **Given** every M31 night analyzed on all frames
- **When** they are ranked by score
- **Then** 09/08 is first; 04/08 and 05/08 are among the last; the order agrees with Aurélien's hand scores except at most one pair
- **Tests**: acceptance (all M31 nights)

### UC07.3.3 Stars display
- **Given** a score out of 10
- **When** it is displayed anywhere
- **Then** it shows 0–5 stars by half-star (score / 2), exact value on hover
- **Tests**: unit (ui format) · e2e

### UC07.3.4 Recalibrate the thresholds
- **Given** the scores of 29/11 (09/08 9.5 vs 9 by hand; 05/08 5.2 vs 2.5; 04/08 4.2 vs 3)
- **When** thresholds are recalibrated on all frames
- **Then** UC07.3.2 passes and the new thresholds are recorded in the Vespera 2 profile with the date and the nights used
- **Tests**: acceptance

---

## F07.4 Analysis file

**Depends on**: F07.2
**Packages**: importer

### UC07.4.1 Save measurements and diagnostic
- **Given** an analysis finished
- **When** it is saved
- **Then** `astro-night-studio/diagnostic.json` holds `measures` (per frame, with file size and date) and `diagnostic` (language-neutral: codes and numbers, no text)
- **Tests**: unit (importer: store)

### UC07.4.2 Reuse measurements
- **Given** a `diagnostic.json` and unchanged frames
- **When** the night is analyzed again (or its site changes)
- **Then** no frame is read; a frame whose size or date changed is measured again
- **Tests**: unit (importer: analyze)

---

## F07.5 Validate the score against the stack

**Depends on**: F08.2, F08.4
**Packages**: core

### UC07.5.1 Score agrees with the stacked images
- **Given** M31 nights stacked by Siril
- **When** the score is compared with the background noise and FWHM measured on each stack
- **Then** the ranking by score matches the ranking by stack quality; disagreements are listed in a report for recalibration
- **Tests**: acceptance
