# Test dataset: the M31 nights

Real nights of M31 taken with Aurélien's Vespera 2 at Rai, near L'Aigle (Orne, France):
48.750° N, 0.581° E, 246 m, time zone Europe/Paris. They live in `C:\Astro\Nuits\M31\` on
Aurélien's PC (hundreds of GB) and are **never committed**. Poor nights are kept on purpose to
work on the user experience.

They drive the opt-in acceptance suite (`ASTRO_DATASET=C:\Astro\Nuits pnpm test:acceptance`, see
[testing/strategy.md](../testing/strategy.md)).

## Nights

Times are UTC as written by the Vespera. "Hand score" is Aurélien's own rating; "app score" is
the score computed by the app on 29/11/2026 (thresholds still to calibrate, see F07.3).

| Night | Frames | Moon | Sky | Noise / frame | Sensor | Hand score | App score | Test case |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 2026-08-09 | 1186 (3 h 17) | 10 %, rises ~3:00 | very dark, stable | 7.4–9.6 | 17–23 °C | 9 | 9.5 | best night |
| 2026-07-20 (frames of 21/07 morning) | 239, 215 stacked (36 min) | 45 %, already set | darkest | 7.4 | 16 °C | 7 | 8.1 (sample) | excellent but short |
| 2026-07-17 | 439 (1 h 13) | 16 %, sets ~21:30 | dark | ? | 19 °C, 80 % humidity | 6.5 | — | **no FITS**: only the Vespera's stacked TIFF `00_empile_vespera.tiff` (linear, 16-bit); M110 cut |
| 2026-06-24 | 590, 491 stacked | 79 %, set just before start | a bit bright at first | 11–12 | 28 °C | 6 | 5.4 (sample) | hot sensor |
| 2026-08-04 | 1330 (4 h 26) | 63 %, rises 21:40 | brightens all night (+50 to +400 ADU) | 15–30 | 22 °C | 3 | 4.2 | **rising Moon** |
| 2026-08-05 | 481 + 150 + 502 (3 sessions) | 52 %, rises ~21:50 | clouds 23:40–0:35 | 11–21 | 17 °C | 2.5 | 5.2 | **clouds and restarts**; `lights`, `lights_2`, `lights_3` |
| 2026-07-29/30 | 1326 (deleted from disk) | full | +170 to +300 | 21–27 | 22 °C | 1 | — | full Moon (no data left) |
| NGC 7000, 2026-07-04 | — | — | — | — | — | — | — | second object (only app files present) |

Vespera 2 reference measurements (green channel): noise 7.0 and raw background 224 ADU under the
darkest sky (21/07). The background is below the OFFSET (240) because white balance is already
applied in the frames.

## Facts measured by hand (hand-over notes, 29/11/2026)

- **FITS header** (Vespera 2): `DATE-OBS` (UTC), `EXPOSURE` (10 s), `TEMP`, `GAIN` (150),
  `OFFSET` (240), `BAYERPAT` (GBRG), `OBJECT`. **No RA/DEC, no site.**
- **Sky**: median of the green pixels in the 4 corners minus 240.
- **Noise**: median absolute deviation of the green pixels after subtracting a smoothed background.
- **Stars**: local maxima above 10 σ. A sudden drop (≈ 2000 → 500) with a only moderately
  brighter sky signals **clouds**.
- **Frame value** ∝ 1/noise². A frame twice as noisy is worth four times less.
- FWHM measured on raw superpixel frames is undersampled: use Siril's registration values (R lines of the `.seq`).
- **Crop**: on 21/07 about 200 px off the top and left (`crop 200 200 3656 1980`).
- **Large object background**: polynomial order 1, 3 samples per corner, nothing elsewhere.
- **Plate solving**: `platesolve 10.6847,41.2690 -focal=250 -pixelsize=2.9 -catalog=localgaia`.
- **SPCC**: absurd B/V slope (catalog star colours too close): normal, ignored.
- **Background neutralization after SPCC**: mandatory (B/V 1.08 → 1.00).
- **GraXpert denoise 0.5** halves the noise. Check the file really changed (once it had been saved before the result came back).
- **Stretch**: linked autostretch → olive tint (disc B/V = 0.58); unlinked autostretch + per-channel `mtf` → neutral but burnt core, milky disc. Aim: asinh-type stretch protecting the core, local contrast (CLAHE) on the starless image, pushed black point (Aurélien's successful reference clips > 50 % of the sky to 0). Aurélien never uses autostretch.
- **StarNet**: on a **stretched** image ("Linear data" unchecked), output "Siril star layer (descreen)". No crop between StarNet and recomposition.
- **Star recomposition** (screen): `pm "1-(1-$06b_objet$)*(1-0.6*$descreen_mask_image$)"`, 0.6 = star intensity.
- **Disk**: `process` takes ~210 MB per frame (≈ 250 GB for 1186 frames); delete after stacking, keep `pp_light_.seq` renamed `bilan_pp_light_.seq`.

## Expected results (V1 acceptance)

These are the acceptance criteria of V1 (see the UC references for the details).

| # | Expected | Use cases |
| --- | --- | --- |
| A1 | Importing all M31 nights ranks 09/08 best, 04/08 and 05/08 among the worst; rising Moon (04/08) and clouds (05/08) reported. | UC07.3.2, UC07.2.3, UC07.2.4 |
| A2 | The three sessions of 05/08 are grouped into one night. | UC01.2.2 |
| A3 | 17/07 (no FITS) is imported from the TIFF and processed from step 1. | UC01.7.1, UC09.2.4 |
| A4 | Quality reports of 24/06 and 21/07 are computed from their `bilan_pp_light_.seq`. | UC08.4.1 |
| A5 | Merging 09/08 + 21/07 is proposed with an estimated gain; adding 04/08 is advised against. | UC06.1.1, UC06.1.2 |
| A6 | On 21/07, "Do everything" gives an image without olive tint, M31 halo kept, at least two stretch variants. | UC09.4.1, UC10.5.1, UC10.2.2 |
| A7 | Going back to any step and creating a variant keeps the previous version; the original stack is never modified. | UC09.1.2, UC09.3.2 |
| A8 | Closing the app mid-processing, processing resumes at the last finished step. | UC09.2.3 |
| A9 | No technical option in the normal path; every error says what happened and what to do. | UC14.1.3, UC08.1.4 |
| A10 | Catalog server off, plate solving and SPCC work with local catalogs. | UC10.1.2, UC13.2.3 |
| A11 | `process` is purged after each successful stack. | UC08.3.2 |
| A12 | The catalog shows M31 with its best image; the journal shows every night with thumbnail, score and state. | UC04.2.1, UC03.1.1 |
| A13 | Rai is the default site; at import another site can be chosen or created; the Rai site page lists M31 and all its nights. | UC05.2.1, UC05.2.2, UC05.5.1 |
| A14 | On a PC with Siril, GraXpert and StarNet, the installation check finds and helps fix the 25/11 blockers: firewall, GraXpert path, accented catalog path, missing catalogs. | UC13.1.x, UC13.2.x |
