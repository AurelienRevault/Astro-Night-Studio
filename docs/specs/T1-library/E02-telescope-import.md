# E02 Automatic import from the telescope

Later (not in V1). Specified so that the import screen and instrument profiles leave room for it.

---

## F02.1 Study the Vespera 2 connection

**Goal**: know how to list and download nights from a Vespera 2.
**Depends on**: —
**Packages**: instruments (documentation only)

### UC02.1.1 Document the protocol
- **Given** a Vespera 2 switched on, the PC on its Wi-Fi
- **When** the shared folders and any network API are explored
- **Then** `docs/reference/vespera2-connection.md` describes how to list nights, download frames, resume a download, and what must never be done (deleting on the instrument)
- **Tests**: manual (requires the instrument)

---

## F02.2 List the nights on the telescope

**Depends on**: F02.1, F01.2
**Packages**: instruments, importer, desktop, ui

### UC02.2.1 Nights not yet in the library
- **Given** the telescope is reachable
- **When** the user opens *Import from the telescope*
- **Then** the app lists the nights it holds that are not in the library, with object, date and number of frames
- **Tests**: unit (with a fake instrument server)

---

## F02.3 Download nights in the background

**Depends on**: F02.2, F01.4

### UC02.3.1 Download with resume
- **Given** nights ticked by the user
- **When** the download runs and the connection drops
- **Then** it resumes where it stopped; the night is complete only when every frame is verified; nothing is ever deleted on the instrument without an explicit request
- **Tests**: unit (fake server cutting the connection)

### UC02.3.2 Fetch new nights automatically (option)
- **Given** the option is on and the telescope is detected
- **When** the app starts or the telescope appears on the network
- **Then** new nights are downloaded and analyzed
- **Tests**: unit
