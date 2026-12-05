// SPDX-FileCopyrightText: 2026 Aurélien Revault d'Allonnes and contributors
// SPDX-License-Identifier: AGPL-3.0-or-later

// Bundles the main process (ESM) and the preload script (CommonJS, as Electron requires for
// sandboxed preloads). The workspace packages are TypeScript sources, bundled in; the native
// imaging module and Electron stay external.
import { build } from "esbuild";

const common = { bundle: true, platform: "node", target: "node22", sourcemap: true, logLevel: "info" };
await build({
  ...common,
  entryPoints: ["src/main.ts"],
  outfile: "dist/main.mjs",
  format: "esm",
  external: ["electron", "@astro-night-studio/imaging", "sharp"],
  // some bundled dependencies use require(); give ESM output a require of its own
  banner: { js: "import { createRequire as __createRequire } from 'node:module'; const require = __createRequire(import.meta.url);" },
});
await build({ ...common, entryPoints: ["src/preload.ts"], outfile: "dist/preload.cjs", format: "cjs", external: ["electron"] });
