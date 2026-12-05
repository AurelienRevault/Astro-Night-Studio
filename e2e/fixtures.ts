// SPDX-FileCopyrightText: 2026 Aurélien Revault d'Allonnes and contributors
// SPDX-License-Identifier: AGPL-3.0-or-later

/**
 * F15.2 End-to-end harness (UC15.2.1, UC15.2.3).
 *
 * Every test gets its own temporary workspace:
 *   <tmp>/config  the app's configuration folder (ASTRO_CONFIG_DIR), with English settings,
 *                 a library folder and one site;
 *   <tmp>/Nights  the library folder;
 *   <tmp>/Downloads  where `writeNight` puts synthetic nights, outside the library, as frames
 *                 copied from the instrument usually are.
 * The built app (packages/desktop/dist, packages/ui/dist) is launched on it, and closed and the
 * workspace removed after the test. Nothing outside the temp folder is read or written.
 */
import { mkdtemp, mkdir, rm, writeFile } from "node:fs/promises";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { _electron, test as base, type ElectronApplication, type Page } from "@playwright/test";
import { FALLBACK_OBSERVER } from "../packages/core/src/index";
import type { AstroApi } from "../packages/desktop/src/api";
import { writeNight, type ScenarioId, type SyntheticNight } from "../packages/testkit/src/index";

declare global {
  interface Window {
    astro: AstroApi;
  }
}

const here = dirname(fileURLToPath(import.meta.url));
const repo = resolve(here, "..");
const desktopDir = join(repo, "packages", "desktop");
/** Where reviewable screens are saved (git-ignored), for the ux-reviewer agent (UC15.2.3). */
export const SCREENSHOTS_DIR = join(here, "screenshots");

/** The Electron executable installed with the desktop package. */
const electronPath = createRequire(join(desktopDir, "package.json"))("electron") as unknown as string;

export interface Workspace {
  root: string;
  configDir: string;
  /** Library folder of the settings. */
  libraryPath: string;
  /** Folder where synthetic nights are written, outside the library. */
  downloads: string;
  /** Writes a synthetic night of `packages/testkit` in the downloads folder (not yet in the app). */
  writeNight(scenario: ScenarioId, opts?: { seed?: number }): Promise<SyntheticNight>;
}

export interface Fixtures {
  workspace: Workspace;
  app: ElectronApplication;
  /** The app's main window, once the interface is shown. */
  page: Page;
}

export const test = base.extend<Fixtures>({
  // eslint-disable-next-line no-empty-pattern
  workspace: async ({}, use) => {
    const root = await mkdtemp(join(tmpdir(), "astro-e2e-"));
    const configDir = join(root, "config");
    const libraryPath = join(root, "Nights");
    const downloads = join(root, "Downloads");
    await mkdir(configDir, { recursive: true });
    await mkdir(libraryPath, { recursive: true });
    // the synthetic frames are taken at the fallback site: the default site of the settings
    const site = { id: "testkit", name: "Testkit site", ...FALLBACK_OBSERVER };
    const settings = { version: 1, language: "en", libraryPath, sites: [site], defaultSiteId: site.id };
    await writeFile(join(configDir, "settings.json"), JSON.stringify(settings, null, 2) + "\n", "utf8");
    await use({
      root,
      configDir,
      libraryPath,
      downloads,
      writeNight: (scenario, opts) => writeNight(downloads, scenario, opts),
    });
    await rm(root, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
  },

  app: async ({ workspace }, use, testInfo) => {
    // ASTRO_FAKE_ENGINES takes effect with UC15.2.2 (fake Siril, GraXpert and StarNet)
    const env = { ...process.env, ASTRO_CONFIG_DIR: workspace.configDir, ASTRO_FAKE_ENGINES: "1" } as Record<string, string>;
    // the built interface, never a dev server
    delete env["ASTRO_UI_URL"];
    const app = await _electron.launch({
      executablePath: electronPath,
      args: [desktopDir, "--lang=en-US"],
      cwd: repo,
      env,
    });
    // Playwright's own trace and failure screenshot options do not apply to Electron: done here
    await app.context().tracing.start({ screenshots: true, snapshots: true });
    await use(app);
    if (testInfo.status !== testInfo.expectedStatus) {
      await app.context().tracing.stop({ path: testInfo.outputPath("trace.zip") });
      const win = app.windows()[0];
      if (win) await win.screenshot({ path: testInfo.outputPath("failure.png") }).catch(() => undefined);
    } else {
      await app.context().tracing.stop();
    }
    await app.close();
  },

  page: async ({ app }, use) => {
    const page = await app.firstWindow();
    await page.waitForLoadState("domcontentloaded");
    await use(page);
  },
});

export { expect } from "@playwright/test";

/**
 * Adds the frames of a synthetic night to the library through the app's API, as dropping them and
 * confirming would (the OS drag and drop is not simulated). Returns the night's id.
 */
export async function addNight(page: Page, night: SyntheticNight): Promise<string> {
  return page.evaluate(async (dir) => {
    const ins = await window.astro.inspect([dir]);
    if (!ins.firstFrameUtc) throw new Error(`no frames found in ${dir}`);
    const entry = await window.astro.createNight({
      frames: ins.frames,
      siteId: null,
      objectName: ins.objectName,
      firstFrameUtc: ins.firstFrameUtc,
      copyFrames: false,
    });
    return entry.id;
  }, night.dir);
}

/** Makes the next "open files" dialog of the app return these paths, without showing it. */
export async function stubChooseFiles(app: ElectronApplication, paths: string[]): Promise<void> {
  await app.evaluate(({ dialog }, p) => {
    dialog.showOpenDialog = (async () => ({ canceled: false, filePaths: p })) as typeof dialog.showOpenDialog;
  }, paths);
}

/** UC15.2.3 Saves the current screen as e2e/screenshots/<UC id>.png for review. */
export async function reviewable(page: Page, ucId: string): Promise<string> {
  if (!/^UC\d{2}\.\d+\.\d+$/.test(ucId)) throw new Error(`not a use case id: ${ucId}`);
  const path = join(SCREENSHOTS_DIR, `${ucId}.png`);
  await mkdir(SCREENSHOTS_DIR, { recursive: true });
  await page.screenshot({ path });
  return path;
}
