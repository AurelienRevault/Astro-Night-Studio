# E12 Final image and export

---

## F12.1 Final image screen

**Depends on**: F10.8 (or any kept node)
**Packages**: ui, imaging

### UC12.1.1 Full screen with last sliders
- **Given** a kept version
- **When** the user opens the final image
- **Then** it is shown full screen with a few last sliders (brightness, saturation, noise reduction) and instant preview; every change is a new node
- **Tests**: e2e

---

## F12.2 Export

**Depends on**: F12.1
**Packages**: engine-siril, importer, ui

### UC12.2.1 Export formats
- **Given** a final image
- **When** the user exports with the chosen formats
- **Then** `final/<object>_<date>[_<variant>].fit` (32-bit), `.tif` (16-bit) and `.jpg` (quality 90) are written; the files are checked readable; the thumbnail of the night and of the object are updated
- **Tests**: unit (engine-siril: script) · acceptance

### UC12.2.2 Never overwrite an export
- **Given** a previous export with the same name
- **When** the user exports again
- **Then** a new suffix is used; nothing is overwritten
- **Tests**: unit

### UC12.2.3 Show the files
- **Given** an export done
- **When** the user clicks *Show in folder*
- **Then** Explorer opens on the `final` folder with the file selected
- **Tests**: e2e (shell call stubbed)
