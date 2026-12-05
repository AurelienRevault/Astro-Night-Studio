# E06 Merging nights

Merging nights of one object is a multi-session stack. Frames are weighted by noise (1/noise²).

---

## F06.1 Merge proposal with expected gain

**Goal**: know before computing whether adding a night helps or hurts.
**Depends on**: F07.2
**Packages**: core, ui

### UC06.1.1 Expected gain of each candidate night
- **Given** an object with several nights of the same instrument and filter
- **When** the user opens *Merge nights*
- **Then** the app proposes the best combination and shows, for each candidate night, the expected signal-to-noise gain from the sum of 1/noise² of its kept frames (e.g. adding 21/07 to 09/08 improves the signal by 8 %)
- **Tests**: unit (core: gain from frame weights) · acceptance (09/08 + 21/07 proposed)

### UC06.1.2 A night that would degrade the result
- **Given** a candidate night whose frames are much noisier (04/08)
- **When** the proposal is computed
- **Then** that night is advised against, with the reason (rising Moon, noise)
- **Tests**: unit (core) · acceptance (04/08 advised against)

### UC06.1.3 Incompatible nights
- **Given** nights of another instrument or another filter
- **When** the proposal is computed
- **Then** they are not offered, and the reason is shown on hover
- **Tests**: unit (core)

---

## F06.2 Keep part of a night

**Depends on**: F06.1, F03.3
**Packages**: core, ui

### UC06.2.1 Only before moonrise, or outside clouds
- **Given** a candidate night with a rising Moon or clouds
- **When** the user keeps only the good stretch (or accepts the app's suggestion)
- **Then** the gain is recomputed for the kept frames only
- **Tests**: unit (core)

---

## F06.3 Merged stack

**Depends on**: F06.1, F08.2
**Packages**: engine-siril, importer, ui

### UC06.3.1 Stack the merge
- **Given** a confirmed merge
- **When** the stack runs
- **Then** the result is written in `stacks/<Object>/merge-<date>+<date>/` with the same structure as a night (quality report, processing tree), weighted by noise
- **Tests**: unit (engine-siril: generated script) · acceptance

### UC06.3.2 Merge on the object page
- **Given** a merged stack
- **When** the object page is shown
- **Then** it appears as a stack with its nights, report and processing state
- **Tests**: e2e
