// SPDX-FileCopyrightText: 2026 Aurélien Revault d'Allonnes and contributors
// SPDX-License-Identifier: AGPL-3.0-or-later

import { app, BrowserWindow, dialog, ipcMain, shell } from "electron";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { configDir } from "@astro-night-studio/importer";
import { CHANNELS, type AppInfo, type JobEvent } from "./api";
import { LibraryService } from "./library-service";

const here = dirname(fileURLToPath(import.meta.url));
// With a configuration folder of its own (tests, portable setups), Electron's profile (caches,
// local storage) goes there too, never in the user's own app data.
if (process.env["ASTRO_CONFIG_DIR"]) app.setPath("userData", join(configDir(), "electron"));
let win: BrowserWindow | null = null;

const service = new LibraryService(
  (e: JobEvent) => win?.webContents.send(CHANNELS.job, e),
  () => win?.webContents.send(CHANNELS.libraryChanged),
);

function createWindow() {
  win = new BrowserWindow({
    width: 1280,
    height: 820,
    minWidth: 900,
    minHeight: 600,
    backgroundColor: "#121833",
    title: "Astro Night Studio",
    autoHideMenuBar: true,
    webPreferences: {
      preload: join(here, "preload.cjs"),
      contextIsolation: true,
      sandbox: true,
      nodeIntegration: false,
    },
  });
  // links open in the user's browser, never inside the app
  win.webContents.setWindowOpenHandler(({ url }) => {
    void shell.openExternal(url);
    return { action: "deny" };
  });
  // a file dropped outside the drop zone must not replace the app with the file
  win.webContents.on("will-navigate", (e, url) => {
    if (!url.startsWith(process.env["ASTRO_UI_URL"] ?? "file:")) e.preventDefault();
  });
  const devUrl = process.env["ASTRO_UI_URL"];
  if (devUrl) void win.loadURL(devUrl);
  else void win.loadFile(join(here, "..", "..", "ui", "dist", "index.html"));
  win.on("closed", () => (win = null));
}

function handle<T extends unknown[]>(channel: string, fn: (...args: T) => unknown) {
  ipcMain.handle(channel, (_e, ...args) => fn(...(args as T)));
}

handle(CHANNELS.info, (): AppInfo => ({
  version: app.getVersion(),
  configDir: configDir(),
  nativeMeasure: service.measureEngine(),
  platform: process.platform,
}));
handle(CHANNELS.listNights, () => service.list());
handle(CHANNELS.getNight, (id: string) => service.get(id));
handle(CHANNELS.inspect, (paths: string[]) => service.inspect(paths));
handle(CHANNELS.createNight, (req) => service.create(req as never));
handle(CHANNELS.analyze, (id: string, opts?: { remeasure?: boolean }) => service.enqueue(id, opts?.remeasure ?? false));
handle(CHANNELS.copyFrames, (id: string) => service.enqueueCopy(id));
handle(CHANNELS.removeNight, (id: string) => service.remove(id, (path) => shell.trashItem(path)));
handle(CHANNELS.ignoreNight, (id: string) => service.ignore(id));
handle(CHANNELS.ignoredNights, () => service.ignored());
handle(CHANNELS.unignoreNight, (dataDir: string) => service.unignore(dataDir));
handle(CHANNELS.objectThumbnail, (key: string) => service.objectThumbnail(key));
handle(CHANNELS.getSettings, () => service.getSettings());
handle(CHANNELS.saveSettings, (s) => service.saveSettings(s as never));
handle(CHANNELS.addSite, (site, makeDefault: boolean) => service.addSite(site as never, makeDefault));
handle(CHANNELS.chooseFolder, async () => {
  const r = await dialog.showOpenDialog(win!, { properties: ["openDirectory"] });
  return r.canceled ? null : (r.filePaths[0] ?? null);
});
handle(CHANNELS.chooseFiles, async () => {
  const r = await dialog.showOpenDialog(win!, {
    properties: ["openFile", "openDirectory", "multiSelections"],
    filters: [{ name: "FITS", extensions: ["fit", "fits", "fts"] }],
  });
  return r.canceled ? [] : r.filePaths;
});
handle(CHANNELS.showInFolder, (path: string) => shell.showItemInFolder(path));

app.whenReady().then(async () => {
  await service.start();
  createWindow();
});
app.on("window-all-closed", () => app.quit());
