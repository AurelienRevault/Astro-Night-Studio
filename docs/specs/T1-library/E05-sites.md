# E05 Observing sites

Vespera 2 frames do not record where they were taken (checked on every M31 night): the app manages
sites. The site drives Moon, dawn and dusk times (about 30 minutes apart between Lyon and Brittany
for the same night), later the useful SPCC catalog parts and the sky quality per site.

Priority for a night: site chosen for the night (`night.json`) → `SITELAT`/`SITELONG` in the
header → default site → centre of France, reported as approximate.

---

## F05.1 Sites in the settings

**Goal**: save sites once, with a default.
**Depends on**: —
**Packages**: importer, core

### UC05.1.1 Add a site from coordinates
- **Given** settings with or without sites
- **When** a site is added with decimal or degree-minute coordinates (`48°45'N 0°34'E`, W/O or negative for west)
- **Then** it is saved with name, latitude, longitude, elevation and time zone; the first site becomes the default
- **Tests**: unit (importer: settings, coordinate parsing)

### UC05.1.2 Change the default site
- **Given** several sites
- **When** the user marks another one as default
- **Then** new nights use it; existing nights keep theirs
- **Tests**: unit (importer: settings)

### UC05.1.3 No site yet
- **Given** no site saved
- **When** a night is analyzed
- **Then** Moon and dawn times are computed for the centre of France and reported as approximate
- **Tests**: unit (core: site resolution)

---

## F05.2 Site at import

**Depends on**: F05.1, F01.2
**Packages**: ui, importer

### UC05.2.1 Proposed site
- **Given** a plan for frames without position in the header
- **When** the import panel opens
- **Then** the default site is proposed; with `SITELAT`/`SITELONG`, the nearest saved site, or the header position
- **Tests**: unit (importer: plan) · e2e

### UC05.2.2 Create a site without leaving the import
- **Given** the import panel
- **When** the user chooses *New site* and enters it (same ways as F05.4)
- **Then** the site is saved and attached to the night being imported
- **Tests**: e2e

---

## F05.3 Change a night's site

**Depends on**: F05.1, F03.2
**Packages**: importer, desktop, ui

### UC05.3.1 Change and recompute
- **Given** an analyzed night
- **When** the user picks another site on the night page
- **Then** `night.json` is updated and the diagnostic is recomputed **without reading any frame** (Moon, dawn, events, score)
- **Tests**: unit (importer: analyze with cached measurements) · e2e

---

## F05.4 Sites screen

**Goal**: manage the list of sites comfortably.
**Depends on**: F05.1
**Packages**: ui, desktop

### UC05.4.1 List of sites
- **Given** saved sites
- **When** the user opens *Sites*
- **Then** each site shows name, small map, number of nights, cumulated exposure; the default site has a star
- **Tests**: e2e

### UC05.4.2 Add a site by searching a town
- **Given** the add form
- **When** the user types a town or village name
- **Then** matching places are proposed (offline gazetteer or a geocoding service — to decide), coordinates and elevation filled in, adjustable on a small map
- **Tests**: unit (search on a fixture gazetteer) · e2e

### UC05.4.3 Add a site from the computer's position
- **Given** Windows location is allowed
- **When** the user chooses *Use this computer's position*
- **Then** coordinates are filled in, to confirm
- **Tests**: unit (position provider stubbed)

### UC05.4.4 Edit a site
- **Given** a site with nights
- **When** its coordinates change
- **Then** the diagnostics of its nights are recomputed (no frame read)
- **Tests**: unit

### UC05.4.5 Delete a site
- **Given** a site
- **When** the user deletes it
- **Then** it is deleted only if no night uses it; otherwise the app offers to move its nights to another site first
- **Tests**: unit · e2e

### UC05.4.6 First launch
- **Given** no site saved at first launch
- **When** the app starts
- **Then** it offers to create the default site from the computer's position, to confirm
- **Tests**: e2e
- **Depends on**: F13.5

---

## F05.5 Site page

**Depends on**: F05.4
**Packages**: ui, desktop

### UC05.5.1 Objects and nights of a site
- **Given** the Rai site with the M31 nights
- **When** the user opens it (from the list of sites or by clicking the site on a night page)
- **Then** it shows map, number of nights, cumulated exposure, best score, average sky quality (background and noise of the best frames), season of observations, the objects photographed there and the nights, filterable by object and score
- **Tests**: e2e · acceptance (Rai lists M31 and all its nights)
