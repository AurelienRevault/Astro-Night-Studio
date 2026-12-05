// SPDX-FileCopyrightText: 2026 Aurélien Revault d'Allonnes and contributors
// SPDX-License-Identifier: AGPL-3.0-or-later

import vue from "@vitejs/plugin-vue";
import { defineConfig } from "vite";

// The built interface is opened from disk by Electron, so asset paths must be relative.
export default defineConfig({
  base: "./",
  plugins: [vue()],
  server: { port: 5173, strictPort: true },
  build: { outDir: "dist", emptyOutDir: true, target: "chrome130" },
});
