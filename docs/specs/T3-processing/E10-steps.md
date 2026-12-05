# E10 Processing steps

Each feature is one step of the pipeline ([E09](E09-pipeline.md)). Every step: default settings
from the instrument profile and the object type, a check with a verdict, no expert option in the
normal path (P3, P6). Measured facts come from [test-dataset-m31.md](../../reference/test-dataset-m31.md).

---

## F10.1 Plate solving

**Depends on**: F09.2, F04.1, F13.2
**Packages**: engine-siril, catalog

### UC10.1.1 Solve right after stacking
- **Given** a stack and the object from the catalog
- **When** the step runs
- **Then** `platesolve <RA>,<DEC> -focal=<profile> -pixelsize=<profile> -catalog=localgaia` succeeds and the sampling found is within 3 % of the theoretical value (Vespera 2: 2.39″/px)
- **Tests**: unit (engine-siril: script) · acceptance (2026-07-20)

### UC10.1.2 Catalog server down
- **Given** no network (VizieR unreachable)
- **When** the step runs
- **Then** it succeeds with the local Gaia catalog; without a local catalog it fails with a code pointing to the installation screen
- **Tests**: acceptance (network off) · unit (error code)

### UC10.1.3 Solution kept after crop
- **Given** a solved image cropped (and possibly rotated) at step 2
- **When** colour calibration runs
- **Then** the WCS is still valid (or the image is solved again automatically)
- **Tests**: acceptance
- **Notes**: open technical point: does Siril keep the solution after `crop` / rotation?

---

## F10.2 Background extraction

**Depends on**: F09.2, F11.2
**Packages**: engine-siril, engine-tools, core

### UC10.2.1 Small object: GraXpert AI
- **Given** an object small compared with the field
- **When** the step runs
- **Then** GraXpert AI background extraction (subtraction) is used; fallback `subsky 1 -dither`
- **Tests**: unit (choice of method) · acceptance (NGC 7000 or a small object when available)

### UC10.2.2 Large object: corner samples only
- **Given** an object whose apparent size is large compared with the field (M31 in the Vespera 2 field)
- **When** the step runs
- **Then** Siril polynomial order 1 with samples only in the 4 corners (about 10 per corner, avoiding bright stars) is used; the halo of the object is preserved
- **Tests**: unit (sample placement) · acceptance (2026-07-20: removed model is a plain gradient, halo brightness kept)

### UC10.2.3 In between: both methods side by side
- **Given** an object near the size threshold
- **When** the step runs
- **Then** both results are shown side by side to choose
- **Tests**: e2e

### UC10.2.4 Check
- **Given** a background step done
- **When** its check runs
- **Then** the four corners have the same tint and level within tolerance and no dark ring surrounds the object; otherwise the verdict is poor with the advised action
- **Tests**: unit (core: corner statistics on fixture images)
- **Notes**: open point: the size threshold that switches the method.

---

## F10.3 Colour calibration

**Depends on**: F10.1
**Packages**: engine-siril, instruments

### UC10.3.1 SPCC then background neutralization
- **Given** a solved image
- **When** the step runs
- **Then** SPCC runs with the exact sensor name of the profile (to read with `spcc_list oscsensor`), white reference "Average Spiral Galaxy", local catalog; then the background is neutralized (B/V brought to 1.00)
- **Tests**: unit (script) · acceptance (2026-07-20: B/V 1.08 → 1.00)

### UC10.3.2 Dual-band filter
- **Given** a night with the Vespera dual-band filter
- **When** the step runs
- **Then** SPCC narrowband mode is used with the filter's wavelengths and bandwidths from the profile
- **Tests**: unit
- **Notes**: wavelengths and bandwidths still unknown (open question).

### UC10.3.3 Absurd B/V slope ignored
- **Given** a field with stars of very similar colours
- **When** SPCC reports an absurd slope
- **Then** the step does not fail on it; the check relies on background neutrality and star colour spread
- **Tests**: unit (check on recorded SPCC output)

---

## F10.4 Denoise

**Depends on**: F10.3
**Packages**: engine-tools, engine-siril

### UC10.4.1 GraXpert denoise, one pass
- **Given** a calibrated linear image
- **When** the step runs
- **Then** GraXpert AI denoise at strength 0.5 (slider) runs once; fallback `denoise -mod=0.6`; the output must differ from the input (UC09.2.5)
- **Tests**: unit · acceptance (background noise about halved, star count kept)

---

## F10.5 Stretch

**Depends on**: F10.4, F09.5
**Packages**: engine-siril, engine-tools, imaging
**Principles**: P2, P3

### UC10.5.1 Variants, never linked autostretch by default
- **Given** a linear final image
- **When** the step runs
- **Then** 2–3 variants are computed — asinh with pushed black point, GraXpert stretch, generalized hyperbolic stretch — and shown side by side; linked autostretch is never the default
- **Tests**: unit (scripts) · acceptance (2026-07-20: no olive tint — disc B/V close to neutral)

### UC10.5.2 Sliders
- **Given** a chosen variant
- **When** the user moves *brightness* or *black point*
- **Then** the preview updates instantly; the full-resolution file follows on release
- **Tests**: e2e

### UC10.5.3 Check
- **Given** a stretched image
- **When** its check runs
- **Then** core not burnt (fraction of saturated pixels in the object below a threshold), dark and neutral background, histogram not clipped on the right
- **Tests**: unit (core: checks on fixture images)
- **Notes**: Aurélien's successful reference clips more than 50 % of the sky to 0: a pushed black point is wanted.

---

## F10.6 Star separation

**Depends on**: F10.5, F13.1 (StarNet found)
**Packages**: engine-tools

### UC10.6.1 StarNet on the stretched image
- **Given** a stretched image
- **When** the step runs
- **Then** StarNet produces a starless image and a star layer (descreen); never on a linear image
- **Tests**: unit (command line) · acceptance (no marked star residue)

### UC10.6.2 No crop until recomposition
- **Given** a starless image and a star layer
- **When** the user tries to crop or reframe before recomposition
- **Then** the app does not offer it (the timeline locks framing steps until recomposition)
- **Tests**: unit (pipeline rules)

---

## F10.7 Object enhancement

**Depends on**: F10.6

### UC10.7.1 Local contrast, saturation, SCNR
- **Given** the starless image
- **When** the step runs
- **Then** local contrast (CLAHE), saturation, and SCNR only if a green cast is measured are applied; sliders *contrast* and *colours*; background stays neutral
- **Tests**: unit (green cast measurement) · acceptance

---

## F10.8 Star recomposition

**Depends on**: F10.7

### UC10.8.1 Screen formula
- **Given** the enhanced object and the star layer
- **When** the step runs
- **Then** `pm "1-(1-$object$)*(1-k*$stars$)"` is applied with k = 0.6 by default (slider *star intensity*); stars are not saturated
- **Tests**: unit (script) · acceptance
