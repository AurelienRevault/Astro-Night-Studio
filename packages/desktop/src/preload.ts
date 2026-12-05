// SPDX-FileCopyrightText: 2026 Aurélien Revault d'Allonnes and contributors
// SPDX-License-Identifier: AGPL-3.0-or-later

import { contextBridge, ipcRenderer, webUtils } from "electron";
import { CHANNELS, type AstroApi, type JobEvent } from "./api";

const call = (channel: string) => (...args: unknown[]) => ipcRenderer.invoke(channel, ...args);

const api: AstroApi = {
  info: call(CHANNELS.info) as AstroApi["info"],
  listNights: call(CHANNELS.listNights) as AstroApi["listNights"],
  getNight: call(CHANNELS.getNight) as AstroApi["getNight"],
  inspect: call(CHANNELS.inspect) as AstroApi["inspect"],
  createNight: call(CHANNELS.createNight) as AstroApi["createNight"],
  analyze: call(CHANNELS.analyze) as AstroApi["analyze"],
  copyFrames: call(CHANNELS.copyFrames) as AstroApi["copyFrames"],
  removeNight: call(CHANNELS.removeNight) as AstroApi["removeNight"],
  ignoreNight: call(CHANNELS.ignoreNight) as AstroApi["ignoreNight"],
  ignoredNights: call(CHANNELS.ignoredNights) as AstroApi["ignoredNights"],
  unignoreNight: call(CHANNELS.unignoreNight) as AstroApi["unignoreNight"],
  objectThumbnail: call(CHANNELS.objectThumbnail) as AstroApi["objectThumbnail"],
  getSettings: call(CHANNELS.getSettings) as AstroApi["getSettings"],
  saveSettings: call(CHANNELS.saveSettings) as AstroApi["saveSettings"],
  addSite: call(CHANNELS.addSite) as AstroApi["addSite"],
  chooseFolder: call(CHANNELS.chooseFolder) as AstroApi["chooseFolder"],
  chooseFiles: call(CHANNELS.chooseFiles) as AstroApi["chooseFiles"],
  showInFolder: call(CHANNELS.showInFolder) as AstroApi["showInFolder"],
  onJob(listener) {
    const f = (_e: unknown, ev: JobEvent) => listener(ev);
    ipcRenderer.on(CHANNELS.job, f);
    return () => ipcRenderer.off(CHANNELS.job, f);
  },
  onLibraryChanged(listener) {
    const f = () => listener();
    ipcRenderer.on(CHANNELS.libraryChanged, f);
    return () => ipcRenderer.off(CHANNELS.libraryChanged, f);
  },
  pathForFile: (file) => webUtils.getPathForFile(file),
};

contextBridge.exposeInMainWorld("astro", api);
