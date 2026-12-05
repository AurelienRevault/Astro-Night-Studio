// SPDX-FileCopyrightText: 2026 Aurélien Revault d'Allonnes and contributors
// SPDX-License-Identifier: AGPL-3.0-or-later

// F15.2 End-to-end harness: Playwright drives the built Electron app (see e2e/fixtures.ts).
// `pnpm test:e2e` builds the interface and the main process first.
import { defineConfig } from "@playwright/test";

const ci = !!process.env["CI"];

export default defineConfig({
  testDir: "e2e",
  testMatch: "**/*.e2e.ts",
  testIgnore: "acceptance/**",
  // one Electron app at a time: the tests are few and each launch is heavy
  workers: 1,
  fullyParallel: false,
  forbidOnly: ci,
  retries: ci ? 1 : 0,
  timeout: 60_000,
  expect: { timeout: 15_000 },
  outputDir: "test-results",
  reporter: ci ? [["list"], ["html", { open: "never", outputFolder: "playwright-report" }]] : [["list"]],
  // traces and failure screenshots are taken by the `app` fixture (Playwright's options do not
  // apply to Electron)
});
