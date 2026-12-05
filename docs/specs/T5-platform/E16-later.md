# E16 Later

Ideas kept so that V1 does not close the door on them. Not specified in detail: when one becomes
a priority, `/spec-change` turns it into features and use cases.

| Feature | Idea | What V1 must not prevent |
| --- | --- | --- |
| F16.1 Other instruments | Seestar, Dwarf, Vespera Pro profiles, once real frames are available (the seller of the dual-band filter owns a Seestar and a Dwarf). | Everything instrument-specific in profiles. |
| F16.2 macOS and Linux | Electron, Siril, GraXpert and StarNet exist on all three. | No Windows path outside E13. |
| F16.3 Cloud version | Collection, thumbnails and final images synced; frames never leave the PC; sharing. | `core` and `ui` reusable; API typed (F14.5). |
| F16.4 Remote telescope control | Start and follow a session from the app, like a small observatory. | The telescope connection of E02 in the instrument profile. |
| F16.5 Night planning | Best night and slot for an object: Moon (phase, height, distance), weather, astronomical night, object height, site horizon; avoid zenith passages with alt-az mounts (elongation 0.15 → 0.28 near the zenith on M31). | Keep FWHM, elongation, transparency and sky background per site and per night. |
| F16.6 Mosaics | Pointing advice (F11.3) extended to multi-panel plans. | Framings in sky coordinates. |
| F16.7 Deconvolution, local retouching, masks | Expert tools behind an *Advanced* door. | Processing tree accepts any step type. |
| F16.8 MCP server | Let an assistant query the collection and run steps. | API typed (F14.5). |
