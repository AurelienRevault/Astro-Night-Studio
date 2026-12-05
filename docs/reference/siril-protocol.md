# Siril protocol for the Vespera 2 (manual reference)

This is the manual protocol Aurélien used in Siril 1.4 before the app existed (full French
version: https://claude.ai/artifact/3sXTAoab7wY4mBd6M3CvhB). The processing assistant
([T3](../specs/T3-processing/)) automates it, with the corrections learned on M31 (see the
last column and [test-dataset-m31.md](test-dataset-m31.md)).

Vespera 2: Sony IMX585 colour sensor, 3840 × 2160 px, 2.9 µm pixels, 250 mm at f/5,
**2.39″/pixel**, field ≈ 2.6° × 1.4°, Bayer GBRG.

Two entry points: **raw FITS** (recommended, starts at phase 1) or the **TIFF master** stacked by
the Vespera (linear, looks almost black; starts at phase 2).

## Steps

| # | Phase | Manual step (Siril) | Check | What the app changes |
| --- | --- | --- | --- | --- |
| 0 | 1 Preprocessing | Script [`Vespera2_Preprocessing.ssf`](Vespera2_Preprocessing.ssf): `link`, `calibrate -debayer`, `register -2pass`, `seqapplyreg -filter-round=2.5k -filter-wfwhm=3k`, `stack rej w 3 3 -norm=addscale -output_norm -rgb_equal -weight=wfwhm -32b` | Console without red errors; colour image; quality report good (roundness ≥ 0.85, ≤ 30 % frames rejected, no star-count drop); round stars at 100 % | Frames rejected from the diagnostic; **noise weighting** instead of `wfwhm`; disk check; purge `process` keeping `bilan_pp_light_.seq` |
| 1 | 2 Linear | Crop the irregular edges (rotation and re-centering leave a noisier corner, often on the same side; ~200 px on M31) | No black, blurred or graded edge left | Crop computed from the coverage and noise maps, **after** plate solving, combined with framing (E11) |
| 2 | 2 Linear | Background: GraXpert-AI (subtraction); fallback Siril polynomial order 1, dither | Same tint and brightness in the 4 corners; no dark halo around the object | **Large object**: polynomial order 1, samples in the corners only; both methods side by side when in between |
| 3 | 2 Linear | Plate solving: object name → coordinates, 250 mm, 2.9 µm | "Image successfully plate solved", ≈ 2.39″/px | Done **right after stacking**, coordinates from the catalog, local Gaia catalog |
| 4 | 2 Linear | SPCC: Sony IMX585, filter (or narrowband mode for dual-band), white ref "Average Spiral Galaxy" | Neutral grey background, varied star colours | **Background neutralization** afterwards; absurd B/V slope ignored |
| 5 | 2 Linear | Denoise: GraXpert-AI one pass; fallback `denoise -mod=0.6` | Smoother background, small stars and filaments kept | Strength 0.5; **check the file really changed** |
| — | | Save `02_lineaire_calibre.fit` (restart point) | | Every step is a file; the tree makes any step a restart point |
| 6 | 3 Stretch | `autostretch -linked`, fine tuning with histogram | Dark grey background, histogram foot not touching the edge, core not white | **Never linked autostretch by default** (olive tint): asinh + pushed black point, GraXpert stretch, GHS as variants |
| 6b | 3 Stretch | StarNet on the stretched image ("Linear data" unchecked, "Siril star layer (descreen)"), starless image processed alone, star recomposition | Smaller, fewer stars, no dark halo | Recomposition by **screen formula** `pm "1-(1-$object$)*(1-k*$stars$)"`, slider k (0.6) |
| 7 | 3 Stretch | SCNR (Average Neutral, 1) only if green cast | No green, no magenta | Applied when a green cast is measured |
| 8 | 3 Stretch | Saturation `satu 0.3 1.5` | Object colours out, neutral background | Slider; on the starless image; plus local contrast (CLAHE) |
| 9 | 3 Stretch | Export FITS 32-bit, TIFF 16-bit, JPEG 90 | | Formats to choose; `final\` folder; thumbnail in the catalog |

## Troubleshooting learned the hard way

These become checks of the installation module (E13) or error messages of the engines (E08, E10).

| Symptom | Cause | Fix |
| --- | --- | --- |
| Script finds no image | Wrong working directory | Working dir = the folder **containing** `lights` |
| Unreadable file | Non-FITS in `lights`; macOS `._*` files (4 KB, `.fits` extension) and `.DS_Store` | Ignore them at import (591 such files on M31, 28/11) |
| Tiny stack | `-framing=min` | Never use it |
| Absurd colours after stacking | Bayer orientation | Preferences → FITS/Debayer → bottom-up |
| GraXpert "cannot access or execute the GraXpert path" | GraXpert path not set in Siril | Set it automatically |
| GraXpert script hangs | Python debug mode on | Turn it off |
| Plate solving fails, libcurl error 28 | VizieR down, or firewall blocking `siril.exe`, `siril-cli.exe`, Siril's `python.exe` | Local Gaia catalog; guided firewall rules |
| "localgaia not available" although the file exists | Accent in `C:\Users\Aurélien` | Catalogs in `C:\Astro\catalogues`; `set core.catalogue_gaia_astro=…` |
| SPCC refuses to run | Image not solved, or Gaia offline | Solve first; local SPCC catalog |
| Failure above 2000 frames on Windows | Open file limit | Split into batches (as the Naztronomy script does) |
| Waxy look | Denoise too strong or two passes | One pass, lower strength |
