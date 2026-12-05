// SPDX-FileCopyrightText: 2026 Aurélien Revault d'Allonnes and contributors
// SPDX-License-Identifier: AGPL-3.0-or-later

import { dirname, join } from "node:path";
import { addNight, expect, reviewable, stubChooseFiles, test } from "./fixtures";

test.describe("F03.2 Night page", () => {
  test("UC03.2.4 shows the folder the user chose for the frames, apart from the night folder", async ({ app, page, workspace }) => {
    const night = await workspace.writeNight("dark-night");
    await stubChooseFiles(app, [night.dir]);
    // "Show the frames" opens the file explorer: record what it is asked instead
    await app.evaluate(({ shell }) => {
      const shown: string[] = [];
      (globalThis as { shown?: string[] }).shown = shown;
      shell.showItemInFolder = (path: string) => void shown.push(path);
    });
    await page.getByRole("button", { name: "Add a night", exact: true }).click();
    await page.getByRole("dialog", { name: "Add a night" }).getByRole("button", { name: "Add the night", exact: true }).click();

    const framesRow = page.getByRole("definition").filter({ hasText: night.dir });
    await expect(page.getByRole("term").filter({ hasText: /^Frames folder$/ })).toBeVisible({ timeout: 30_000 });
    await expect(framesRow.getByText(night.dir, { exact: true })).toBeVisible();
    const nightFolder = join(workspace.libraryPath, "M31", night.date);
    await expect(page.getByText(nightFolder, { exact: true })).toBeVisible();
    await framesRow.scrollIntoViewIfNeeded();
    await reviewable(page, "UC03.2.4");

    await framesRow.getByRole("button", { name: "Show the frames", exact: true }).click();
    await expect.poll(() => app.evaluate(() => (globalThis as { shown?: string[] }).shown ?? [])).toHaveLength(1);
    const [shown] = await app.evaluate(() => (globalThis as { shown?: string[] }).shown ?? []);
    expect(dirname(dirname(shown!))).toBe(night.dir);
  });

  test("UC03.3.1 draws the quality curve as a smooth line, broken only between sessions", async ({ page, workspace }) => {
    const night = await workspace.writeNight("clouds");
    const id = await addNight(page, night);
    await page.evaluate((i) => window.astro.analyze(i), id).catch(() => undefined);
    await page.getByRole("button", { name: /M31/ }).first().click();

    const chart = page.getByRole("img", { name: "Quality through the night" });
    await expect(chart).toBeVisible({ timeout: 30_000 });
    const d = (await chart.locator("path.line").getAttribute("d")) ?? "";
    // cubic pieces only, no straight segments: the staircase of the median is gone
    expect(d).toMatch(/^M/);
    expect(d).toContain("C");
    expect(d).not.toMatch(/L/);
    await chart.scrollIntoViewIfNeeded();
    await reviewable(page, "UC03.3.1");
  });
});
