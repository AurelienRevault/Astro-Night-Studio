# Astro Night Studio — night manager and processing studio for smart telescopes

Desktop app to manage astrophotography nights from smart telescopes (catalog by object, night journal, quality rating) and to guide the user step by step to the best possible image. Siril, GraXpert and StarNet remain the processing engines; the app drives them. Developed and tested with a Vaonis Vespera 2.

The user interface will be available in English, French and Spanish from the start. Everything in this repository (code, comments, command line, file names, documentation) is in English.

## Status: batch 2

| Done | Package |
| --- | --- |
| Instrument profile for the Vespera 2, detection from the FITS header | `instruments` |
| Built-in object catalog (name → coordinates, size, orientation; names in en/fr/es) | `catalog` |
| Frame measurements in Rust: sky background, noise, star count, in parallel | `imaging` |
| Night diagnostic: per-frame quality index, transparency (clouds), Moon, dawn, gaps, score out of 10 and in stars, cumulative exposure, language-neutral summary | `core` |
| User-facing texts in English, French and Spanish (night summary, events, times, durations, coordinates) | `i18n` |
| Night inventory (`lights`, `lights_2`… sessions), header reading, import plan, observing sites, analysis file, developer command line | `importer` |
| Library: nights whose frames are left where they are, and nights organized in the library folder | `importer` |
| Desktop app: night list, night page (quality chart, score criteria), adding a night by drag and drop, settings | `desktop`, `ui` |

Next: organizing the frames of a night in the library folder (optional), then `engine-siril` (stacking and processing).

Detailed specifications, status and what comes next: [`docs/`](docs/README.md) — start with [`docs/STATUS.md`](docs/STATUS.md).

## Desktop app

```powershell
pnpm install
pnpm app
```

`pnpm app` builds the interface and opens the app. The first `pnpm install` downloads Electron
(about 100 MB). During development, `pnpm app:dev` serves the interface with Vite, so changes to
`packages/ui` appear without rebuilding.

- **Adding a night**: drop the lights (files or whole folders) anywhere in the window, or use
  *Add a night*. The app reads their headers, shows the object, the date and the sessions, then
  creates the night's folder in the library (`<library>/<Object>/<YYYY-MM-DD>`) and analyzes the
  frames in the background. **Nothing is moved**: by default the frames stay where they are and
  the night's folder only holds the app's files. Tick *Also copy the frames* (or use *Copy the
  frames into the library* on the night page) to copy them into `lights`, `lights_2`… — the
  originals are never moved or deleted.
- **Library folder** (Settings, the gear at the bottom left): every night has its folder there. Nights already organized
  there as `Object/YYYY-MM-DD/lights` appear in the list too. A second night of the same object
  on the same date gets `YYYY-MM-DD_2`.
- **Nights, Catalog**: the menu shows the nights (with a filter by object) and the catalog of
  objects; an object opens its page with all its nights. Each object shows a picture
  made from your own images (an exported final image, else the last stretched processing step,
  else the instrument's stack, else a raw stack stretched automatically), kept as
  `astro-night-studio/thumbnail.jpg` in the night folder; a drawing of the kind of object
  otherwise.
- **Night date**: the evening the night started, read from the frames (a frame taken at 0:30
  on 30 July belongs to the night of 29 July).

### Where things are stored

```
C:\Astro\Nuits\M31\2026-08-09\
  lights\                  frames (if they were copied, or organized by hand)
  astro-night-studio\      the app's files for this night
    diagnostic.json        analysis (measurements, quality, score)
    frames.json            list of the frames, when they are kept elsewhere
    night.json             settings of the night (observing site)
    thumbnail.jpg          small picture made from the best image of the folder
```

The `astro-night-studio` subfolder only holds files the app wrote. Its analysis can always be
rebuilt from the frames; for a night whose frames are kept elsewhere, `frames.json` is the only
record of where they are, so keep it. The app's data folder (`%APPDATA%\astro-night-studio`) holds
`settings.json` and the library index `library.json`; the index is rebuilt from the library
folder if it is lost.

## Setup on Windows

1. **Node.js 22 LTS**: https://nodejs.org (Windows installer).
2. **Allow PowerShell scripts** for your account (npm and pnpm need it), once:
   ```powershell
   Set-ExecutionPolicy -Scope CurrentUser -ExecutionPolicy RemoteSigned
   ```
3. **pnpm**: `npm install -g pnpm@10`, then check with `pnpm --version`.
   (`corepack enable` also works, but only in an administrator terminal; otherwise it fails with `EPERM … C:\Program Files\nodejs\pnpx`.)
4. In the app folder: `pnpm install`.

The Rust module is optional for testing: without it, the app uses a TypeScript version of the same measurements, about 20 times slower. See "Rust module" below.

## Developer command line

The desktop app does not exist yet; this command line is a developer tool. Its labels are in English; the night summary follows the language setting (`--lang en|fr|es` to override).

```powershell
# one night
pnpm astro night C:\Astro\Nights\M31\2026-08-09

# a quick look: 15 frames measured per session
pnpm astro night C:\Astro\Nights\M31\2026-08-09 --sample 15

# save where your nights are, once (then `library` and `plan` use it by default)
pnpm astro config library C:\Astro\Nights

# rank every night of the library
pnpm astro library

# import plan for folders copied from the Vespera (nothing is moved)
pnpm astro plan D:\Vespera\export1 D:\Vespera\export2
```

Frame folders are never modified. The nights folder may also have its legacy French name (`Nuits`).

### Where things are stored

| What | Where |
| --- | --- |
| Code | this repository (once packaged, the app installs like any desktop app) |
| User settings: language, library folder, observing sites, default site | the user's configuration folder: `%APPDATA%\astro-night-studio\settings.json` on Windows, `~/Library/Application Support/astro-night-studio` on macOS, `~/.config/astro-night-studio` on Linux |
| Per-night files: `diagnostic.json`, `night.json` | the night folder, so they travel with the data |

`pnpm astro config` shows the settings file and its content; `pnpm astro config lang fr` sets the language. Settings saved by earlier development versions (`%APPDATA%\astro-app`, or `C:\Astro\settings.json` / `reglages.json` at the data root) are imported automatically the first time a night or library folder is given; the old file can then be deleted.

### Night analysis file

Each analysis is saved next to the night, in `diagnostic.json`:

- `measures`: raw measurements of every frame (sky background, noise, stars), with the file size and date. They are reused by later analyses as long as the frame has not changed: running the analysis again, or changing the night's site, reads no frame.
- `diagnostic`: score, events, sessions, exposure times, the quality of every frame, and a language-neutral summary of the curve. This is what the app displays (night page and chart) and renders in the user's language; it is recomputed from the measurements on every analysis.

Options: `--remeasure` reads every frame again, `--no-save` writes nothing. The command line groups the curve into 10-minute slots for readability; the file keeps every frame.

### Observing sites

Vespera 2 frames do not record where they were taken: save the site once. It is used for the Moon and dawn times (about 30 minutes apart between Lyon and Brittany for the same night, for instance).

```powershell
pnpm astro site add Rai 48.750 0.581 --elevation 246           # the first site becomes the default site
pnpm astro site add "Brittany holidays" "48°05'N" "4°20'W"    # west: W, O or a negative longitude
pnpm astro site default Rai
pnpm astro site night C:\Astro\Nights\M31\2026-08-05 "Brittany holidays"   # a night taken elsewhere
pnpm astro site                                                 # list the sites
```

Priority for a night: site chosen for the night (`night.json`) → position written in the FITS header by the instrument (`SITELAT`/`SITELONG`, not written by Vaonis) → default site (user settings) → centre of France, reported as approximate. `--site 48.85,2.35` forces a site for one command.

## Rust module (`packages/imaging`)

The Rust module measures frames about 20 times faster than the TypeScript fallback. Two ways to get it.

### Option A: download it from GitHub

*Actions* tab of the repository, latest successful "CI" run on `main`, `imaging-windows` artifact. Copy `imaging.win32-x64-msvc.node` into `packages\imaging`.

### Option B: build it (lightweight install, without the Visual Studio editor)

Allow about twenty minutes, mostly downloads (a few GB).

**1. Install Microsoft's C++ build tools (Build Tools)**

The lightest way: one command, in a PowerShell terminal opened as administrator. It installs only the MSVC x64/x86 compiler and the Windows 11 SDK, without the Visual Studio editor and without keeping the download cache:

```powershell
winget install --id Microsoft.VisualStudio.2022.BuildTools --source winget --override "--passive --wait --norestart --nocache --add Microsoft.VisualStudio.Component.VC.Tools.x86.x64 --add Microsoft.VisualStudio.Component.Windows11SDK.22621 --addProductLang En-us"
```

Or with the graphical installer:

1. Download the *Build Tools for Visual Studio*: https://visualstudio.microsoft.com/visual-cpp-build-tools/
2. Run `vs_BuildTools.exe`. Skip the *Workloads*: in the **Individual components** tab, tick only **MSVC v143 - VS 2022 C++ x64/x86 build tools (Latest)** and the latest **Windows 11 SDK**. Debuggers, AddressSanitizer, ATL, CMake, vcpkg and the ARM64 tools are not needed.
3. In **Installation locations**, untick "Keep download cache after the installation".
4. Click *Install* and wait.

The Build Tools are used under the Visual Studio Community license, free for individuals.

**2. Install Rust**

1. Download `rustup-init.exe` (64-bit) from https://rustup.rs and run it.
2. Since the C++ tools are already there, rustup does not offer to install Visual Studio. It only asks how to install Rust: type `1` (standard installation), then Enter.
3. Close the window at the end.

**3. Check**

Open a **new** PowerShell terminal (one opened before the installation does not know about Rust yet):

```powershell
rustc --version
cargo --version
```

**4. Build the module**

```powershell
cd C:\Astro\app
pnpm install
pnpm build:imaging
```

The first build takes one or two minutes and creates `packages\imaging\imaging.win32-x64-msvc.node`. If the warning "measuring with the slower TypeScript version" no longer appears, the Rust module is in use. To compare with the TypeScript version: `$env:ASTRO_FORCE_FALLBACK=1` before the command.

### Troubleshooting

| Message | Cause and fix |
| --- | --- |
| `link.exe not found`, `linker not found` | Incomplete C++ tools: open *Visual Studio Installer*, *Modify* the Build Tools, tick the MSVC x64/x86 tools and the Windows SDK. |
| `cargo` or `rustc` not found | Terminal opened before the installation: open a new one. |
| rustup offers to install Visual Studio | The Build Tools are not installed (yet): finish step 1, then run `rustup-init.exe` again. |
| `corepack enable`: `EPERM: operation not permitted` | Use `npm install -g pnpm@10`, or run `corepack enable` in an administrator terminal. |
| `…npm.ps1 cannot be loaded because running scripts is disabled` | `Set-ExecutionPolicy -Scope CurrentUser -ExecutionPolicy RemoteSigned`, once. |

## Development

```powershell
pnpm test        # tests (vitest)
pnpm typecheck   # type checking
cd packages/imaging; cargo test --lib   # Rust tests
```

Layout: one pnpm repository, TypeScript everywhere except `packages/imaging` (Rust, called from Node through napi-rs). `core` has no system access and no user-facing text: it is the domain, reusable as is in the desktop app and a future web version. User-facing texts live in `i18n` only; adding a language means adding a file in `packages/i18n/src/locales`.

Conventions: everything in the repository is in English (identifiers, enum values, JSON keys, command line, comments, log and technical error messages, file and folder names, commit messages, documentation). User-facing texts are never hard-coded: the code produces data and codes, the `i18n` package turns them into text.

## Credits

Siril (https://siril.org), GraXpert and StarNet remain the processing engines of the app. Ephemerides: astronomy-engine.

## License

Copyright (C) 2026 Aurélien Revault d'Allonnes and contributors.

Astro Night Studio is free software: you can redistribute it and/or modify it under the terms of the
GNU Affero General Public License as published by the Free Software Foundation, either version 3 of
the License, or (at your option) any later version. It is distributed in the hope that it will be
useful, but WITHOUT ANY WARRANTY; see the [LICENSE](LICENSE) file for details.

Siril, GraXpert and StarNet are separate programs with their own licenses; Astro Night Studio runs
them but does not include their code.

For a commercial license (using Astro Night Studio without the obligations of the AGPL), contact
the author. Contributions are welcome: see [CONTRIBUTING.md](CONTRIBUTING.md) and the
[Contributor License Agreement](CLA.md).
