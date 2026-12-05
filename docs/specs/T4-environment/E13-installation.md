# E13 Installation check and repair

At first launch, then on demand, the app checks every prerequisite and offers a one-click
repair. Each check comes from a real blocker of 25/11/2026 (see
[siril-protocol.md](../../reference/siril-protocol.md#troubleshooting-learned-the-hard-way)).
While an essential check fails, the *Stack* button says why it is disabled.

All checks live behind one interface (`check() → {status, code, data}`, `repair()`), Windows
specifics isolated in this module.

---

## F13.1 External tools

**Packages**: desktop (new `environment` module), engine-siril, engine-tools

### UC13.1.1 Siril found and recent enough
- **Given** Siril installed in a usual place, or not
- **When** the check runs
- **Then** `siril-cli.exe` is found (usual paths, PATH, settings) and its version read; missing or too old → code with download link and a *Locate* button
- **Tests**: unit (fake file system and fake `siril-cli --version`)

### UC13.1.2 GraXpert known to Siril
- **Given** GraXpert installed but not declared in Siril (blocker of 25/11)
- **When** the check runs (`get -a` through siril-cli)
- **Then** the problem is reported and *Repair* sets the path in Siril's configuration
- **Tests**: unit (recorded `get -a` outputs)

### UC13.1.3 StarNet found
- **Given** StarNet 2 in `C:\Astro\StarNet2` or elsewhere
- **When** the check runs
- **Then** `starnet2.exe` and its weights are found, or a code with download link and *Locate*
- **Tests**: unit

### UC13.1.4 Siril Python environment and debug mode
- **Given** Siril's Python environment broken, or its Python debug mode on
- **When** the check runs (minimal script through siril-cli; configuration read)
- **Then** each problem is reported; *Repair* resets the environment or turns debug mode off
- **Tests**: unit (recorded outputs)

---

## F13.2 Catalogs and paths

### UC13.2.1 Paths without accents
- **Given** any path the app passes to Siril (library, catalogs, scripts)
- **When** it contains an accent or a space
- **Then** the check fails with the path; *Repair* proposes a location under `C:\Astro` and updates Siril's configuration (`set core.catalogue_gaia_astro=…`)
- **Tests**: unit (path validation)

### UC13.2.2 Local Gaia and SPCC catalogs
- **Given** `C:\Astro\catalogues\siril_cat_healpix8_astro.dat` and the SPCC parts
- **When** the check runs
- **Then** presence and size are checked; the SPCC parts needed for the default site's visible sky are listed; *Repair* downloads what is missing into `C:\Astro\catalogues`
- **Tests**: unit (fake catalog folder)

### UC13.2.3 Network down
- **Given** local catalogs present and no network
- **When** plate solving or SPCC runs
- **Then** they work (see UC10.1.2)
- **Tests**: acceptance

---

## F13.3 Network access through the firewall

### UC13.3.1 Test each Siril program
- **Given** Windows firewall blocking `siril.exe`, `siril-cli.exe` or Siril's `python.exe` (`%LOCALAPPDATA%\siril\venv\Scripts`)
- **When** the check runs a connection test from each
- **Then** each blocked program is named, with guided instructions and the exact paths to allow
- **Tests**: unit (fake results) · manual (real firewall)

---

## F13.4 Disk space

### UC13.4.1 Enough space for the next stack
- **Given** the library disk
- **When** the check runs
- **Then** free space is shown against the largest unstacked night (≈ 210 MB per frame for the Vespera 2); *Repair* lists `process` folders that can be purged
- **Tests**: unit

---

## F13.5 First launch

**Depends on**: F13.1, F05.4

### UC13.5.1 Guided first launch
- **Given** no settings file
- **When** the app starts
- **Then** a short guide asks the language (system language proposed), the library folder (without accents, `C:\Astro\Nights` proposed), the default site (computer position proposed), then runs the checks
- **Tests**: e2e (fresh profile)

---

## F13.6 Installation screen

**Depends on**: F13.1
**Packages**: ui

### UC13.6.1 Green and red badges
- **Given** the checks done
- **When** the user opens *Installation* in Settings
- **Then** each check is a green or red badge with one sentence and a *Repair* button when available; re-check on demand
- **Tests**: e2e (fake environment)
