# E11 Framing

Once the object is known and the image solved, the app proposes the final framing: three
rectangles drawn on the image, one click to choose. Framings are described in sky coordinates,
so they do not depend on the instrument.

---

## F11.1 Framing reference

**Goal**: know the usual framing of the most photographed objects.
**Depends on**: F04.1
**Packages**: catalog

### UC11.1.1 Hand-written reference for about 30 objects
- **Given** `catalog/framings.json`
- **When** an object is looked up (M31, M42, M45, North America, Pelican, Heart and Soul, Veil…)
- **Then** it returns one or more framings: centre (RA/DEC), angle to north, field width, advised format (16:9, 3:2, 4:5, 1:1), mandatory elements with coordinates (M31: core, M32, M110), optional elements, wide / narrow field variants
- **Tests**: unit (catalog: schema validation of the file)

### UC11.1.2 Object without reference
- **Given** an object not in the reference
- **When** a framing is asked
- **Then** one is computed from the catalog size and orientation (object on the long axis, margin around it)
- **Tests**: unit (catalog)

---

## F11.2 Usual, optimized or free framing

**Depends on**: F11.1, F10.1, F08.5
**Packages**: core, ui
**Principles**: P1, P2, P6

### UC11.2.1 Usual framing (default)
- **Given** a solved image
- **When** the framing step opens
- **Then** the usual framing is projected on the image and selected by default; if it does not fit the field, the variant adapted to the field, or the best compromise keeping the mandatory elements, is used, and what is missing is said (e.g. M110 is cut)
- **Tests**: unit (core: projection with WCS fixtures) · acceptance (M31 on 2026-07-20)

### UC11.2.2 Optimized framing
- **Given** the coverage and noise maps
- **When** the optimized framing is computed
- **Then** the usual framing is moved or tightened to avoid noisy or poorly covered areas while keeping the mandatory elements; the difference is explained (e.g. north-east corner removed: 1.7 times noisier than the centre)
- **Tests**: unit (core)

### UC11.2.3 Free framing
- **Given** the framing step
- **When** the user moves and resizes the rectangle
- **Then** the noise map is overlaid; the check warns when an edge is more than 1.3 times noisier than the centre or a mandatory element is cut
- **Tests**: e2e

### UC11.2.4 Rotation only if cheap
- **Given** a framing whose angle differs from the image
- **When** it is applied
- **Then** a rotation is offered only if the lost corners stay small; the crop (and rotation) are applied by Siril
- **Tests**: unit (core: loss computation)

---

## F11.3 Pointing advice for the next session

**Depends on**: F11.2

### UC11.3.1 Shift advice
- **Given** a usual framing off-centre in the acquired field
- **When** the framing step is shown
- **Then** the app says in which direction and by how much to shift the pointing next time
- **Tests**: unit (core)

---

## F11.4 Framing reference builder

Low priority, outside V1. Separate tool `tools/framing-builder` (TypeScript, ASTAP): analyzes the
geometry of published images (never keeps them), groups framings by field size, weighs them by
popularity, writes `framings.json`. Sources: Wikimedia Commons first; AstroBin and
astrometry.net only with written permission. Spec: https://claude.ai/artifact/BwRi6EEGznjBJvTTbMwYdB

### UC11.4.1 Prototype on five objects
- **Given** Wikimedia Commons images of M31, M42, M45, North America, Heart
- **When** the tool runs
- **Then** it outputs 1–3 dominant framings per object and field range, with mandatory elements, and keeps no image
- **Tests**: unit (grouping on synthetic solutions)
