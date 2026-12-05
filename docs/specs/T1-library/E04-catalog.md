# E04 Catalog and object pages

---

## F04.1 Built-in object catalog

**Goal**: name → coordinates, type, size, orientation, names in each language.
**Depends on**: —
**Packages**: catalog

### UC04.1.1 Resolve an object name
- **Given** a header `OBJECT` value (e.g. "M31", "Andromeda", "NGC7000", "North America")
- **When** the catalog resolves it
- **Then** it returns the catalog id, coordinates, type, apparent size and orientation, and its names in en/fr/es; unknown names return nothing and keep the header value
- **Tests**: unit (catalog)

---

## F04.2 Catalog screen

**Depends on**: F04.1, F01.3
**Packages**: desktop, ui

### UC04.2.1 One card per object
- **Given** a library with nights of several objects
- **When** the user opens *Catalog*
- **Then** each object shows its best picture, number of nights, cumulated exposure and best score
- **Tests**: e2e

### UC04.2.2 Object picture
- **Given** an object with nights
- **When** its picture is chosen
- **Then** it is, in order: an exported final image, else the last stretched processing step, else the instrument's stack, else a raw stack stretched automatically; else a drawing of the kind of object; kept as `astro-night-studio/thumbnail.jpg`
- **Tests**: unit (importer: thumbnail)

---

## F04.3 Object page

**Depends on**: F04.2
**Packages**: ui

### UC04.3.1 Nights of an object compared
- **Given** an object with several nights
- **When** the user opens it
- **Then** its nights are listed with score, kept exposure, sky background and noise, best first; stacks and final images are listed under them (once E08 and E12 exist)
- **Tests**: e2e

### UC04.3.2 Start a merge from the object page
- **Given** an object page
- **When** the user clicks *Merge nights*
- **Then** the merge proposal (F06.1) opens for this object
- **Tests**: e2e
- **Depends on**: F06.1
