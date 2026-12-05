# E01 Manual night import

The user brings the frames of a night into the app from a local disk, a USB key, a memory card
or a synced folder. The import screen is shared with the automatic import (E02).

---

## F01.1 Drop frames and read their headers

**Goal**: drop files or folders anywhere and see at once what they contain.
**Depends on**: —
**Packages**: importer, desktop, ui
**Principles**: P1, P5

### UC01.1.1 Drop files or folders anywhere in the window
- **Given** the app is open on any screen
- **When** the user drags FITS files or folders over the window
- **Then** a drop overlay covers the window; on drop, the import panel opens with the dropped paths
- **Tests**: e2e (drop overlay appears, import panel opens)

### UC01.1.2 Choose folders or files with a button
- **Given** the night list
- **When** the user clicks *Add a night* and picks folders or files
- **Then** the same import panel opens as for a drop
- **Tests**: e2e (dialog stubbed, panel opens)

### UC01.1.3 Read the headers of every frame
- **Given** dropped paths containing FITS frames, possibly in nested folders
- **When** the app inspects them
- **Then** it lists the frames with `DATE-OBS`, `EXPOSURE`, `TEMP`, `GAIN`, `OFFSET`, `BAYERPAT`, `OBJECT`, and recognizes the instrument from the header
- **Tests**: unit (importer: fitsHeader on fixture headers; instrument detection)

### UC01.1.4 Ignore files that are not frames
- **Given** a folder with frames plus JPEG, TIFF previews, macOS `._*` files (4 KB, `.fits` extension) and `.DS_Store`
- **When** the app inspects it
- **Then** only real FITS frames are counted; ignored files are counted apart and never block the import
- **Tests**: unit (importer: inspection of a fixture folder with `._img-0001.fits`)

**Notes**: 591 `._` files were found on M31 (28/11/2026) and stopped the Siril script.

---

## F01.2 Import plan

**Goal**: before anything is written, show what the night will be.
**Depends on**: F01.1
**Packages**: importer, ui
**Principles**: P5, P1

### UC01.2.1 Show the plan
- **Given** inspected frames
- **When** the import panel is shown
- **Then** it shows the recognized object (catalog name in the user's language), the night date, the sessions, the number of frames, the total exposure, the proposed site, and the disk space needed if frames are copied
- **Tests**: unit (importer: plan) · e2e (panel shows object, date, sessions, frames)

### UC01.2.2 Group the sessions of one night
- **Given** frames from `lights`, `lights_2`, `lights_3` of the same object and evening (05/08 case)
- **When** the plan is built
- **Then** they form **one** night with three sessions
- **Tests**: unit (importer: night inventory) · acceptance (2026-08-05)

### UC01.2.3 Date the night by its evening
- **Given** a frame taken at 0:30 local time on 30/07
- **When** the plan is built
- **Then** the night is dated 29/07
- **Tests**: unit (importer: night date)

### UC01.2.4 Several nights or objects in one drop
- **Given** dropped folders covering two objects or two evenings
- **When** the plan is built
- **Then** the plan lists one night per object and evening, each created separately
- **Tests**: unit (importer: plan)

---

## F01.3 Create the night where the frames are

**Goal**: add a night without moving or duplicating hundreds of GB.
**Depends on**: F01.2
**Packages**: importer, desktop
**Principles**: P4

### UC01.3.1 Create the night folder
- **Given** a confirmed plan, without *Also copy the frames*
- **When** the user confirms
- **Then** `<library>/<Object>/<YYYY-MM-DD>/astro-night-studio/` is created with `frames.json` (paths of the frames) and `night.json` (site); the frames are not touched; the night appears in the list
- **Tests**: unit (importer: library — "references dropped frames where they are")

### UC01.3.2 Second night of the same object and date
- **Given** the library already holds `M31/2026-08-09`
- **When** another night of M31 on the same date is created
- **Then** its folder is `M31/2026-08-09_2`
- **Tests**: unit (importer: library)

### UC01.3.3 Rebuild the index
- **Given** `library.json` is lost
- **When** the app starts
- **Then** the index is rebuilt from the library folder, nights organized by hand (`Object/YYYY-MM-DD/lights`) included
- **Tests**: unit (importer: library)

---

## F01.4 Copy the frames into the library

**Goal**: keep a night's frames together with its files when the user wants it.
**Depends on**: F01.3
**Packages**: importer, desktop, ui
**Principles**: P4, P5

### UC01.4.1 Copy at import or later
- **Given** a night whose frames are kept elsewhere
- **When** the user ticks *Also copy the frames* at import, or clicks *Copy the frames into the library* on the night page
- **Then** frames are copied into `lights`, `lights_2`… (one folder per session); originals are never moved or deleted; measurements are kept (no re-measuring)
- **Tests**: unit (importer: library — copy) · e2e (progress shown on the night page)

### UC01.4.2 Not enough disk space
- **Given** a copy needing more space than free on the library disk
- **When** the copy starts
- **Then** nothing is written and the user sees how much is needed and how much is free
- **Tests**: unit (importer: library, free space stubbed)

### UC01.4.3 Resume an interrupted copy
- **Given** a copy interrupted (app closed, disk unplugged)
- **When** the app restarts or the user retries
- **Then** the copy resumes, skipping frames already copied and verified (size and date); the night shows as complete only when every frame is verified
- **Tests**: unit (importer: copy with a partial target)

---

## F01.5 Duplicates

**Goal**: never import the same frames twice.
**Depends on**: F01.3
**Packages**: importer, ui

### UC01.5.1 Frames already in the library
- **Given** dropped frames of which some are already part of a night (same instrument, same `DATE-OBS`)
- **When** the plan is built
- **Then** the plan names the night that already holds them and leaves them out; if all are known, no night is created
- **Tests**: unit (importer: library — nights that already hold some frames) · e2e

---

## F01.6 Analyze while importing

**Goal**: see the quality of the night without waiting.
**Depends on**: F01.3, F07.1
**Packages**: desktop, importer, ui

### UC01.6.1 Analysis starts at once
- **Given** a night just created
- **When** the import panel closes
- **Then** the analysis runs in the background; the night card shows its progress (frames measured / total); the chart fills from a sample first, then completes
- **Tests**: e2e (progress events reach the card)

---

## F01.7 Import the instrument's stacked TIFF

**Goal**: process a night for which only the instrument's stack exists (17/07 case).
**Depends on**: F01.2
**Packages**: importer, instruments, ui

### UC01.7.1 TIFF only
- **Given** a folder with `00_empile_vespera.tiff` (linear, 16-bit) and no FITS
- **When** it is dropped
- **Then** the plan shows a night "from the instrument's stack" (object from the user or the file name, date from the file or the user), without diagnostic; the night is created and can be processed from step 1 of the assistant
- **Tests**: unit (importer: TIFF detection) · acceptance (2026-07-17)

### UC01.7.2 TIFF next to FITS frames
- **Given** a folder with FITS frames and the instrument's TIFF
- **When** it is dropped
- **Then** the FITS frames make the night; the TIFF is kept as an extra image (shown as the instrument's stack, used for the thumbnail if nothing better)
- **Tests**: unit (importer)

**Notes**: the header of the Vespera TIFF has not been inspected yet; the object may have to be asked.

---

## F01.8 Remove or ignore a night

**Goal**: clean the list without ever losing frames by accident.
**Depends on**: F01.3
**Packages**: importer, desktop, ui
**Principles**: P4

### UC01.8.1 Ignore a night
- **Given** a night in the list
- **When** the user ignores it and confirms
- **Then** it leaves the list and the catalog; no file is touched; it appears in *Ignored nights* in Settings and can come back
- **Tests**: unit (importer: library — ignore) · e2e

### UC01.8.2 Remove a night
- **Given** a night in the list
- **When** the user removes it and confirms
- **Then** its folder in the library goes to the recycle bin (with copied frames if any); frames kept elsewhere are not touched
- **Tests**: unit (importer: library — removes only its own files)
