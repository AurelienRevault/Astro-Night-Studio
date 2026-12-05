// SPDX-FileCopyrightText: 2026 Aurélien Revault d'Allonnes and contributors
// SPDX-License-Identifier: AGPL-3.0-or-later

import { reactive } from "vue";
import { siteIdOf } from "@astro-night-studio/core";
import { isLang } from "@astro-night-studio/i18n";
import type { AppInfo, FramesInspection, JobEvent, NightListItem, Settings } from "@astro-night-studio/desktop/src/api";
import { lang } from "./i18n";

export type View =
  | { name: "nights" }
  | { name: "night"; id: string }
  | { name: "catalog" }
  | { name: "object"; key: string }
  | { name: "settings" };

/** What is being added: the frames dropped, then what their headers say. */
export interface PendingAdd {
  state: "reading" | "ready" | "creating" | "error";
  inspection: FramesInspection | null;
  error: string | null;
  siteId: string | null;
  /** Also copy the frames into the night's lights folders. */
  copyFrames: boolean;
}

export const state = reactive({
  view: { name: "nights" } as View,
  nights: [] as NightListItem[],
  jobs: {} as Record<string, JobEvent>,
  settings: null as Settings | null,
  info: null as AppInfo | null,
  pending: null as PendingAdd | null,
  objectFilter: null as string | null,
  /** Where the back button of a night page leads (the page it was opened from). */
  backTo: { name: "nights" } as View,
  /** Last error of a job (analysis or copy) per night, until the next job of that night. */
  lastErrors: {} as Record<string, string>,
});

const api = () => window.astro;

/** Opens a page; a night page remembers the page it was opened from. */
export function go(view: View) {
  if (view.name === "night" && state.view.name !== "night") state.backTo = state.view;
  state.view = view;
}

export async function refreshNights() {
  state.nights = await api().listNights();
}

export async function init() {
  const [info, settings] = await Promise.all([api().info(), api().getSettings()]);
  state.info = info;
  applySettings(settings);
  await refreshNights();
  api().onLibraryChanged(() => void refreshNights());
  api().onJob((e) => {
    state.jobs[e.nightId] = e;
    if (e.phase === "queued") delete state.lastErrors[e.nightId];
    if (e.phase === "error") state.lastErrors[e.nightId] = e.message ?? "";
    if (e.phase === "done" || e.phase === "error") delete state.jobs[e.nightId];
  });
}

function applySettings(s: Settings) {
  state.settings = s;
  if (s.language && isLang(s.language)) lang.value = s.language;
}

export async function saveSettings(s: Settings) {
  applySettings(await api().saveSettings(JSON.parse(JSON.stringify(s)) as Settings));
}

/** Saves a new site; returns its id. */
export async function addSite(site: Parameters<typeof window.astro.addSite>[0], makeDefault: boolean): Promise<string> {
  applySettings(await api().addSite(site, makeDefault));
  return siteIdOf(site.name);
}

/** Files and folders dropped or chosen: read their headers, then wait for confirmation. */
export async function startAdd(paths: string[]) {
  if (!paths.length) return;
  state.pending = { state: "reading", inspection: null, error: null, siteId: state.settings?.defaultSiteId ?? null, copyFrames: false };
  try {
    const inspection = await api().inspect(paths);
    if (state.pending) {
      state.pending.inspection = inspection;
      state.pending.state = "ready";
    }
  } catch (e) {
    if (state.pending) {
      state.pending.state = "error";
      state.pending.error = e instanceof Error ? e.message : String(e);
    }
  }
}

export async function confirmAdd() {
  const p = state.pending;
  if (!p?.inspection) return;
  p.state = "creating";
  let entry;
  try {
    entry = await api().createNight({
      frames: [...p.inspection.frames],
      siteId: p.siteId,
      objectName: p.inspection.objectName,
      firstFrameUtc: p.inspection.firstFrameUtc!,
      copyFrames: p.copyFrames,
      sources: [...p.inspection.sources],
    });
  } catch (e) {
    p.state = "ready";
    p.error = e instanceof Error ? e.message : String(e);
    return;
  }
  state.pending = null;
  await refreshNights();
  go({ name: "night", id: entry.id });
}

export function cancelAdd() {
  state.pending = null;
}
