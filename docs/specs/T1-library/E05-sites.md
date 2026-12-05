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
- **Then** it is saved with name, latitude, longitude, elevation and time zone; the first site becomes the default; a value the app could read wrong (two values in one field, a whole word, minutes ≥ 60, a letter of the other axis) is refused, what was understood is shown as the user types, and a pair pasted from a map app ("46.6, -1.55") fills both fields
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
- **When** the user chooses *New site*, which opens the *New site* window over the import (the same window as *Add a site* in the settings), and enters it (name, coordinates in decimal or sexagesimal degrees, elevation, time zone; the search by country and address, UC05.4.2, and the computer's position, UC05.4.3, join when F05.4 brings them)
- **Then** the site is saved and attached to the night being imported; a name already used by a site, or an unknown time zone, is refused (the site would be replaced, or the night could not be dated)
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

### UC05.4.2 Find a site from its country and address
- **Given** the *New site* window (from the settings or from the import, UC05.2.2), with the country preselected (country of the default site, else of the system locale)
- **When** the user chooses the country and types an address, complete or not: just the town ("Saint-Véran"), a postcode and town, or a street and town
- **Then** up to 8 matching places of that country are proposed as the user types (name, region, postcode when known), towns first, accents and case ignored ("st veran" finds "Saint-Véran"); choosing one fills the name (editable), latitude, longitude, elevation and time zone, shown on the *Understood* line with the precision reached (town centre or address); the user can still adjust the coordinates by hand before saving
- **Tests**: unit (search on a fixture country list: accents, prefixes, postcode, ranking) · e2e (fixture list, no network)

### UC05.4.7 Towns of a country, offline
- **Given** a country chosen for the first time
- **When** its list of places is not on the computer yet
- **Then** the app downloads it once (GeoNames populated places of that country, a few MB, with elevation and time zone) into its own data folder, says so with the size and progress, and from then on searches that country without network; without network the window says the list cannot be fetched and coordinates can still be typed
- **Tests**: unit (download stubbed, list stored and reused, failure message code)

### UC05.4.8 Precise address, online
- **Given** an address more precise than a town (a street, a place name), or no match in the country's list
- **When** the user asks *Search online*
- **Then** the app queries OpenStreetMap (Nominatim), limited to the chosen country, and proposes its results the same way; nothing is sent before the user asks; elevation and time zone come from the nearest place of the country's list when Nominatim does not give them; if the network or the firewall blocks it (F13.3), the window says so and keeps the offline results
- **Tests**: unit (Nominatim stubbed: request limited to the country, nothing sent without the user's action, failure message code)
- **Depends on**: F13.3

**Notes**: GeoNames data is CC BY 4.0 and OpenStreetMap data ODbL: their attribution is shown in the
window. Nominatim's usage policy applies: an identifying User-Agent without personal data, at most one
request per second, no request while typing (only on *Search online*).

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
