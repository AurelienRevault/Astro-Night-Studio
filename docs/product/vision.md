# Product vision

Astro Night Studio turns the nights of a smart telescope owner into an organized collection and
into the best image those nights can give, without asking the user to become a Siril expert.
It is both a **night manager** (a collection browsable by object, by night and by site) and a
**processing assistant** that guides the user step by step.

## Why

A smart telescope (Vaonis Vespera, ZWO Seestar, Dwarf…) easily produces hundreds of frames per
night and a decent stacked image. Going further runs into three problems:

1. **Organizing nights.** Folders pile up, an interrupted night produces several folders, and one
   no longer knows which night was good or what has been processed.
2. **Qualifying nights.** Moon, clouds, dew, wind: the quality of a night only shows when digging
   into the frames or the Siril console. Adding poor frames degrades the result.
3. **Processing without being an expert.** Siril, GraXpert and StarNet give excellent results but
   need expert knowledge: linked or unlinked stretch, background sampling for a large object,
   colour calibration, star recomposition…

These come from real sessions: on 25/11/2026, two hours to process one night, mostly spent on
installation problems (firewall, accented path, catalogs). Then, on M31, a long session to find
out that autostretch gives an olive tint, that GraXpert eats the halo of a large object, and that
"Save" overwrites the file without warning.

Siril stays the computing engine. The app does not replace it: it makes it accessible and credits
it visibly, as well as GraXpert and StarNet.

## Users

Any smart telescope owner who wants better than the manufacturer's image without becoming an
expert. They observe now and then, accumulate nights on the same objects and forget the details
between sessions. V1 is developed and tested with a **Vespera 2**.

## Non-negotiable principles

Every feature is checked against these principles (the `ux-reviewer` agent uses them).

| # | Principle | In practice |
| --- | --- | --- |
| P1 | Automate when possible | Organizing, diagnostic, cropping, calibration: the app decides when the decision is measurable. |
| P2 | Offer versions rather than trial and error | Where taste matters (background, stretch, stars), compute 2–3 variants and show them side by side. |
| P3 | Simple settings at each step | One or two meaningful sliders ("star intensity", "contrast"); no expert option in the normal path. |
| P4 | Non-destructive | Raw frames and the original stack are never modified; each step writes a new file; any step can be the start of a new branch. |
| P5 | Always know where you are | Every night and every processing shows its state; nothing exists only in memory; the app resumes where it stopped. |
| P6 | Every step ends with a readable check | A verdict (good, fair, poor), one sentence of explanation, the advised action. |
| P7 | Errors say what to do | In the user's language, never a raw code. |
| P8 | Installation checks itself | Known traps (firewall, accents in paths, missing catalogs) are detected and repaired before the first processing. |

## Scope of version 1

| In V1 | Later |
| --- | --- |
| Windows | macOS, Linux (the architecture allows it from the start) |
| Vespera 2 instrument profile; multi-instrument architecture | Seestar, Dwarf, Vespera Pro profiles, once real frames are available |
| Manual import by drag and drop of FITS frames or folders, and of the instrument's stacked TIFF when there is no FITS | Automatic import from the telescope (common import screen ready in V1) |
| Night diagnostic at import, score out of 10 shown in stars | |
| Catalog by object, night journal, observing sites, thumbnails | Advanced search, tags |
| Grouping of a night's sessions, merging nights of one object | Mosaics |
| Full processing assistant with variants and going back | Local retouching, drawn masks |
| Star separation (StarNet) and recomposition | Deconvolution |
| Filter: none, or the Vespera dual-band filter | Other filters |
| Export FITS, TIFF 16-bit, JPEG | Cloud version: collection everywhere, sharing |
| User interface in English, French, Spanish | More languages (one file each) |

## Glossary and domain model

| Term | Meaning |
| --- | --- |
| **Instrument profile** | One per smart telescope model: sensor (exact SPCC name, pixel size, Bayer pattern), focal length, FITS header mapping, exported folder layout, default settings of each step, quality thresholds. Adding an instrument = adding a profile. |
| **Object** | A celestial object (M31, NGC 7635…) resolved from the built-in catalog: coordinates, type, apparent size, orientation, names in each language. The Vespera header has no coordinates: they always come from the catalog. |
| **Night** | A date (the evening the night starts: a frame at 0:30 on 30/07 belongs to the night of 29/07), an observing site, an instrument, a filter, an object. Carries the diagnostic and the score. |
| **Night folder** | `<library>/<Object>/<YYYY-MM-DD>` (`_2` for a second night of the same object and date). The app's files are in its `astro-night-studio/` subfolder. |
| **Session** | One folder of frames (`lights`, `lights_2`…). An interrupted night has several, grouped automatically. |
| **Frame** | One raw exposure (10 s FITS for the Vespera 2). Its value for stacking is proportional to 1/noise². |
| **Stack** | The result of stacking one or more sessions, of one night or of several nights of the same object. Merging nights is a multi-session stack. |
| **Processing tree** | From a stack, each step is a node keeping its input file, its settings, its output file and its verdict. Going back = restarting from a higher node; a variant = a branch. The user marks the version kept for the final image. |
| **Observing site** | A named place with coordinates, elevation and time zone; one default site. Used for Moon, dawn and dusk times. Priority for a night: site chosen for the night → site in the FITS header (`SITELAT`/`SITELONG`) → default site. |
| **Score** | The night's score out of 10, displayed as 0–5 stars by half-star. Depth 60 %, sharpness 25 %, tracking 10 %, sensor 5 % (see [E07](../specs/T2-quality/E07-night-diagnostic.md)). |
| **Verdict** | `good`, `fair` or `poor`, for a frame, a stretch of the night, or a processing step. |
| **Framing** | Usual (from the reference), optimized (avoiding noisy areas) or free; described in sky coordinates. |
