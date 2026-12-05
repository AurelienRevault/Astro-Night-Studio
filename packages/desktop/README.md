# @astro-night-studio/desktop

Electron main process: library, analysis jobs, file system access. The window shows the
interface of `@astro-night-studio/ui` and talks to this process through the typed API in
`src/api.ts` (exposed by `src/preload.ts` as `window.astro`).

- `pnpm app` (at the repository root): builds the interface and this package, then opens the app.
- `pnpm app:dev`: same, with the interface served by Vite (changes appear without rebuilding).
