// SPDX-FileCopyrightText: 2026 Aurélien Revault d'Allonnes and contributors
// SPDX-License-Identifier: AGPL-3.0-or-later

import type { ElectronApplication, Locator, Page } from "@playwright/test";
import { expect, reviewable, stubChooseFiles, test, type Workspace } from "./fixtures";

/** Opens the import of a synthetic night and chooses "New site…"; returns both windows. */
async function openNewSite(app: ElectronApplication, page: Page, workspace: Workspace): Promise<{ dialog: Locator; win: Locator }> {
  const night = await workspace.writeNight("dark-night");
  await stubChooseFiles(app, [night.dir]);
  await page.getByRole("button", { name: "Add a night", exact: true }).click();
  const dialog = page.getByRole("dialog", { name: "Add a night" });
  await dialog.getByLabel("Observing site").selectOption({ label: "New site…" });
  const win = page.getByRole("dialog", { name: "New site" });
  await expect(win).toBeVisible();
  return { dialog, win };
}

const LAT = "Latitude (°, north positive)";
const LON = "Longitude (°, east positive)";

test.describe("F05.2 Site at import", () => {
  test("UC05.2.2 creates a site without leaving the import, attached to the night", async ({ app, page, workspace }) => {
    const { dialog, win } = await openNewSite(app, page, workspace);
    const site = dialog.getByLabel("Observing site");
    const create = dialog.getByRole("button", { name: "Add the night", exact: true });

    // a window of its own, over the import: the list still shows the site chosen so far
    await expect(win.getByLabel("Name", { exact: true })).toBeFocused();
    await expect(site.locator("option:checked")).toHaveText("Testkit site");

    await win.getByLabel("Name", { exact: true }).fill("Garden");
    await win.getByLabel(LAT).fill("46,6");
    await win.getByLabel(LON).fill("1°33'W");
    await win.getByLabel("Elevation (m)").fill("40");
    await expect(win.getByText("Understood: 46.60° N, 1.55° W", { exact: true })).toBeVisible();
    await reviewable(page, "UC05.2.2");
    await win.getByRole("button", { name: "Save the site", exact: true }).click();
    await expect(win).toBeHidden();

    // the new site is saved in the settings, and chosen for this night (not made the default)
    await expect(site.locator("option:checked")).toHaveText("Garden");
    await expect(site).toBeFocused();
    await expect(dialog.getByRole("status")).toHaveText("“Garden” saved and used for this night.");
    const settings = await page.evaluate(() => window.astro.getSettings());
    const garden = settings.sites.find((s) => s.name === "Garden");
    expect(garden).toMatchObject({ latitudeDeg: 46.6, elevationM: 40 });
    expect(garden!.longitudeDeg).toBeCloseTo(-1.55, 6);
    expect(settings.defaultSiteId).toBe("testkit");

    await create.click();
    await expect(dialog).toBeHidden();
    const id = await page.evaluate(async () => (await window.astro.listNights())[0]!.id);
    await expect
      .poll(async () => page.evaluate(async (i) => (await window.astro.getNight(i)).file?.site.name ?? null, id), { timeout: 30_000 })
      .toBe("Garden");
  });

  test("UC05.2.2 leaving the New site window keeps the site chosen before, and the import open", async ({ app, page, workspace }) => {
    const { dialog, win } = await openNewSite(app, page, workspace);
    const site = dialog.getByLabel("Observing site");
    await expect(win.getByRole("button", { name: "Save the site", exact: true })).toBeDisabled();

    // the cancel button
    await win.getByRole("button", { name: "Don't add a site", exact: true }).click();
    await expect(win).toBeHidden();
    await expect(site.locator("option:checked")).toHaveText("Testkit site");
    await expect(site).toBeFocused();

    // Escape closes the New site window only, not the import
    await site.selectOption({ label: "New site…" });
    await win.getByLabel("Name", { exact: true }).fill("Gar");
    await page.keyboard.press("Escape");
    await expect(win).toBeHidden();
    await expect(dialog).toBeVisible();
    await expect(site.locator("option:checked")).toHaveText("Testkit site");
    await expect(dialog.getByRole("button", { name: "Add the night", exact: true })).toBeEnabled();
  });

  test("UC05.2.2 UC05.1.1 a pair pasted from a map fills both fields; a pair in one field is refused", async ({ app, page, workspace }) => {
    const { dialog, win } = await openNewSite(app, page, workspace);
    const lat = win.getByLabel(LAT);
    const lon = win.getByLabel(LON);
    await win.getByLabel("Name", { exact: true }).fill("Garden");

    await lat.evaluate((input) => {
      const data = new DataTransfer();
      data.setData("text/plain", "46.6, -1.55");
      input.dispatchEvent(new ClipboardEvent("paste", { clipboardData: data, bubbles: true, cancelable: true }));
    });
    await expect(lat).toHaveValue("46.6");
    await expect(lon).toHaveValue("-1.55");
    await expect(win.getByText("Understood: 46.60° N, 1.55° W", { exact: true })).toBeVisible();

    // typed (not pasted) into one field, the pair would be read as 46.6° and -1.55 minutes
    await lat.fill("46.6, -1.55");
    await expect(win.getByText("Latitude not understood. Type for example 46.6 or 46°36'N (south: negative or S).", { exact: true })).toBeVisible();
    await expect(win.getByRole("button", { name: "Save the site", exact: true })).toBeDisabled();
  });

  test("UC05.2.2 refuses a name already used by a site, which would replace it", async ({ app, page, workspace }) => {
    const { dialog, win } = await openNewSite(app, page, workspace);
    await win.getByLabel("Name", { exact: true }).fill("Testkit Site");
    await win.getByLabel(LAT).fill("46.6");
    await win.getByLabel(LON).fill("-1.55");

    await expect(
      win.getByText("A site already has this name: pick it in the list above, or give this one another name.", { exact: true }),
    ).toBeVisible();
    await expect(win.getByRole("button", { name: "Save the site", exact: true })).toBeDisabled();
    await expect(dialog.getByRole("button", { name: "Add the night", exact: true })).toBeDisabled();
  });

  test("UC05.2.2 refuses an unknown time zone, which could not date the night", async ({ app, page, workspace }) => {
    const { dialog, win } = await openNewSite(app, page, workspace);
    await win.getByLabel("Name", { exact: true }).fill("Garden");
    await win.getByLabel(LAT).fill("46°36'N");
    await win.getByLabel(LON).fill("1°33'W");
    const save = win.getByRole("button", { name: "Save the site", exact: true });
    await win.getByLabel("Time zone").fill("Europe/Pariss");
    await expect(win.getByText("Unknown time zone: write it like Europe/Paris.", { exact: true })).toBeVisible();
    await expect(save).toBeDisabled();
    await win.getByLabel("Time zone").fill("Europe/Paris");
    await expect(save).toBeEnabled();
  });

});

test.describe("F05.1 Sites in the settings", () => {
  test("UC05.1.1 the settings add a site in the same New site window", async ({ page }) => {
    await page.getByRole("button", { name: "Settings", exact: true }).click();
    await expect(page.getByLabel("Name", { exact: true })).toBeHidden();
    await page.getByRole("button", { name: "Add a site", exact: true }).click();

    const win = page.getByRole("dialog", { name: "New site" });
    await expect(win.getByLabel("Name", { exact: true })).toBeFocused();
    await win.getByLabel("Name", { exact: true }).fill("Garden");
    await win.getByLabel(LAT).fill("46°36'N");
    await win.getByLabel(LON).fill("1°33'W");
    await expect(win.getByText("Understood: 46.60° N, 1.55° W", { exact: true })).toBeVisible();
    await win.getByLabel("Make default").check();
    await win.getByRole("button", { name: "Save the site", exact: true }).click();

    await expect(win).toBeHidden();
    await expect(page.getByText("Garden", { exact: true })).toBeVisible();
    const settings = await page.evaluate(() => window.astro.getSettings());
    expect(settings.defaultSiteId).toBe("garden");

    // Escape leaves without saving
    await page.getByRole("button", { name: "Add a site", exact: true }).click();
    await win.getByLabel("Name", { exact: true }).fill("Field");
    await page.keyboard.press("Escape");
    await expect(win).toBeHidden();
    expect((await page.evaluate(() => window.astro.getSettings())).sites.map((s) => s.name)).not.toContain("Field");
  });
});
