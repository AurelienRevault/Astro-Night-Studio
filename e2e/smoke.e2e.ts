// SPDX-FileCopyrightText: 2026 Aurélien Revault d'Allonnes and contributors
// SPDX-License-Identifier: AGPL-3.0-or-later

import { readdir, stat } from "node:fs/promises";
import { join } from "node:path";
import type { Page } from "@playwright/test";
import { addNight, expect, reviewable, stubChooseFiles, test } from "./fixtures";

/** Files under `dir` (recursively) that are not among the given frames. */
async function otherFiles(dir: string, frames: string[]): Promise<number> {
  const known = new Set(frames);
  let n = 0;
  for (const e of await readdir(dir, { withFileTypes: true, recursive: true })) {
    if (e.isFile() && !known.has(join(e.parentPath, e.name))) n++;
  }
  return n;
}

/**
 * The night date as the English interface writes it ("Wednesday 12 August 2026"), formatted in
 * the app's window so that the same ICU data is used.
 */
function englishNightDate(page: Page, date: string): Promise<string> {
  return page.evaluate(
    (d) =>
      new Intl.DateTimeFormat("en-GB", { weekday: "long", day: "numeric", month: "long", year: "numeric", timeZone: "UTC" }).format(
        new Date(`${d}T12:00:00Z`),
      ),
    date,
  );
}

const escapeRegExp = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

test.describe("F15.2 End-to-end harness", () => {
  test("UC15.2.1 the night list shows the synthetic nights", async ({ page, workspace }) => {
    // two scenarios with different dates, hence different night folders (M31/<date>)
    const dark = await workspace.writeNight("dark-night");
    const moon = await workspace.writeNight("moonrise", { seed: 2 });
    expect(dark.dir).not.toBe(moon.dir);

    await addNight(page, dark);
    await addNight(page, moon);

    await expect(page.getByText("2 nights", { exact: true })).toBeVisible();
    for (const night of [dark, moon]) {
      const row = page.getByRole("button", { name: new RegExp(escapeRegExp(await englishNightDate(page, night.date))) });
      await expect(row).toBeVisible();
      await expect(row).toContainText("M31");
    }
  });

  test("UC15.2.1 the app runs on the temporary settings folder", async ({ app, page, workspace }) => {
    const info = await page.evaluate(() => window.astro.info());
    expect(info.configDir).toBe(workspace.configDir);
    const settings = await page.evaluate(() => window.astro.getSettings());
    expect(settings.libraryPath).toBe(workspace.libraryPath);
    const userData = await app.evaluate(({ app }) => app.getPath("userData"));
    expect(userData.startsWith(workspace.root)).toBe(true);
  });

  test("UC15.2.3 UC01.1.4 the add-night screen notes the ignored macOS files, saved for review", async ({ app, page, workspace }) => {
    const night = await workspace.writeNight("macos-files");
    const ignored = await otherFiles(night.dir, night.frames);
    expect(ignored).toBeGreaterThan(0);

    await stubChooseFiles(app, [night.dir]);
    await page.getByRole("button", { name: "Add a night", exact: true }).click();

    await expect(
      page.getByText(`${ignored} other files (macOS ._ files, previews) are not FITS images and are left aside.`, { exact: true }),
    ).toBeVisible();

    const shot = await reviewable(page, "UC01.1.4");
    expect(shot).toMatch(/[\\/]e2e[\\/]screenshots[\\/]UC01\.1\.4\.png$/);
    expect((await stat(shot)).size).toBeGreaterThan(0);
  });

  test("UC01.2.1 the import plan names the sessions and keeps its main action in view", async ({ app, page, workspace }) => {
    // a long library path (temp folders) must not widen the dialog past the window
    const night = await workspace.writeNight("macos-files");
    await stubChooseFiles(app, [night.dir]);
    await page.getByRole("button", { name: "Add a night", exact: true }).click();

    const dialog = page.getByRole("dialog");
    await expect(dialog.getByText("lights", { exact: true })).toBeVisible();
    const create = dialog.getByRole("button", { name: "Add the night", exact: true });
    await expect(create).toBeEnabled();
    await expect(create).toBeInViewport({ ratio: 1 });
    const scrollsSideways = await dialog.evaluate((d) => d.scrollWidth > d.clientWidth);
    expect(scrollsSideways).toBe(false);
  });
});
