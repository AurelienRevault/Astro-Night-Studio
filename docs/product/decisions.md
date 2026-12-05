# Decisions

Newest first. Each decision says what was decided and why, so that it is not reopened by
accident. Add new ones with `/spec-change`.

| Date | Decision | Why |
| --- | --- | --- |
| 2026-12-05 | A new site is entered in a *New site* window (modal) opened from the import and from the settings, never inline in the page. | Aurélien's choice: one place, the same everywhere, the page behind stays as it was. |
| 2026-12-05 | The quality curve is drawn from the diagnostic's median-smoothed index, averaged once more with Gaussian weights and drawn as a monotone cubic spline; verdicts and events stay those of the diagnostic. | The median gives plateaus drawn as steps; changing only the drawing keeps the stored analyses valid. |
| 2026-12-05 | Coordinates the app could read wrong are refused rather than guessed (`parseAngle`); what was understood is shown as the user types. | A pasted "46.6, -1.55" was read as 46.57° and saved; a wrong site spoils the Moon, dawn and score of every night there. |
| 2026-12-05 | A site is found from its country and an address, complete or not. Offline first: the country's list of places (GeoNames, downloaded once per country, with elevation and time zone) answers town-level searches; OpenStreetMap Nominatim only on request, for a street or place name, limited to the country. | "Just the town" must work without network; a more precise address needs a geocoding service, used only when the user asks, so nothing typed leaves the computer by default. |
| 2026-12-05 | Synthetic frames hold raw ADU as the Vespera writes them: dark sky 224 under an OFFSET of 240 (header only), same level on the four Bayer channels; scenarios use fixed UTC dates and the fallback site (moonrise on 2026-08-06, moonless night on 2026-08-12). | Measuring a synthetic frame must give the same numbers as a real one, and the scenarios must not depend on the machine's time zone. |
| 2026-12-05 | Recorded fixtures from real nights are kept as text, named after their night, with instrument serial numbers replaced by zeros. | The repository is public; a serial identifies Aurélien's telescope. |
| 2026-12-05 | A frame is a `.fit`/`.fits`/`.fts` file whose name does not start with `._`; other files are counted apart, never read, never block an import. | macOS leaves a `._` file with the same extension next to every frame (591 on M31), which stopped the analysis and the Siril script. |
| 2026-12-05 | Specifications live in `docs/` as themes → epics → features → use cases; status only in `docs/STATUS.md`; tests named after use case IDs. | Short development sessions need to know at once what is done and what is next. |
| 2026-12-05 | End-to-end tests drive the real Electron app with Playwright; real nights are an opt-in acceptance suite, synthetic FITS fixtures are the default. | The real nights weigh hundreds of GB and stay on Aurélien's PC; CI must run without them. |
| 2026-11-30 | Every night has its folder in the library (`Object/YYYY-MM-DD`); dropped frames stay where they are (`frames.json` lists them) unless the user asks to copy them; the app's files go in `astro-night-studio/`. | Never move or duplicate hundreds of GB without asking; keep the app's files apart from the user's. |
| 2026-11-30 | The library index is `library.json` in the app's data folder, rebuilt from the library folder if lost (SQLite postponed). | Simple, readable, enough for hundreds of nights. Revisit when the processing tree and merges need queries. |
| 2026-11-30 | The interface talks to the main process through a typed API (`window.astro`, IPC); the HTTP/WebSocket server (Fastify) is postponed. | The typed interface keeps the door open to HTTP (cloud, MCP) without its cost now. |
| 2026-11-29 | Target all smart telescope owners; V1 developed and tested with the Vespera 2; instrument profiles. | Wider audience; no Seestar or Dwarf frames yet. |
| 2026-11-29 | Name: **Astro Night Studio** (`astro-night-studio`). | Fits the community naming (AstroBin, N.I.N.A.). |
| 2026-11-29 | Electron + TypeScript, Vue 3 + Vite, Rust module (napi-rs) for pixel computations only; Siril is the reference for full-resolution rendering. | One language for the app logic; Rust only where Node is slow. |
| 2026-11-29 | Windows only for V1, architecture ready for macOS and Linux. | Aurélien's PC; Siril, GraXpert, StarNet and Electron exist on all three. |
| 2026-11-29 | Everything in the repository in English; user interface in English, French, Spanish; texts only in `i18n`. | Possible open source release. |
| 2026-11-29 | Night score: objective, measurements only. Depth 60 % (10 × √(equivalent dark-sky duration / 3 h)), sharpness 25 % (FWHM), tracking 10 % (elongation), sensor 5 % (temperature). Useful field not in the score. Kept-frames ratio shown, not scored. | Each criterion measures a different aspect of the final stack, without double counting. |
| 2026-11-29 | Night analysis saved in `diagnostic.json`: raw measurements per frame (reused while the file does not change) + recomputable diagnostic without text. | Re-analysis (new site, new scoring) without reading the frames again. |
| 2026-11-29 | Stretch never uses linked autostretch by default; variants: asinh with pushed black point, GraXpert stretch, GHS. | Linked autostretch gives an olive tint with the Vespera sensor (weak blue). |
| 2026-11-29 | Large object background: Siril polynomial order 1, samples in the corners only; GraXpert AI for small objects. | GraXpert removes the halo of M31. |
| 2026-11-29 | Frames weighted by noise (1/noise²), not by FWHM, when stacking and merging. | Adding noisy frames with `-weight=wfwhm` degraded the result. |
| 2026-11-25 | Never run `seqapplyreg -framing=min`. | With field rotation and Vespera re-centering, the common area becomes tiny. |
| 2026-11-25 | All paths passed to Siril free of accents and spaces; default data root `C:\Astro`. | The local Gaia catalog was unreadable under `C:\Users\Aurélien`. |

## Open questions

- [ ] Exact wavelengths and bandwidths of the Vespera dual-band filter (SPCC narrowband mode).
- [ ] Minimum Siril version (1.4.3?).
- [ ] Open source licence, compatible with Siril and GraXpert (GPL-3).
- [ ] Model and timing of a cloud version.
- [ ] Domain name and GitHub repository (the code is not under git yet).
- [ ] Vespera 2 Wi-Fi / file-sharing protocol for automatic import.

## Sources

Design documents written in French during the first sessions (claude.ai project *Astrophotographie*):

- Requirements v2, 29/11/2026: https://claude.ai/artifact/Y3ZmHDj3jAnqbodFdpgK9a (replaces v1 of 26/11: https://claude.ai/artifact/9WaqkfactYYDK3Tuk1Sq9z)
- Siril protocol for the Vespera 2: https://claude.ai/artifact/3sXTAoab7wY4mBd6M3CvhB (summarized in [reference/siril-protocol.md](../reference/siril-protocol.md))
- Framing reference builder (low priority): https://claude.ai/artifact/BwRi6EEGznjBJvTTbMwYdB
- Night quality report page: https://claude.ai/artifact/9a2GKCsYLogcahcBxwUf81
- Hand-over notes on M31 (`notes-passation-app-vespera.md`, project docs), summarized in [reference/test-dataset-m31.md](../reference/test-dataset-m31.md)
