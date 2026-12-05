// SPDX-FileCopyrightText: 2026 Aurélien Revault d'Allonnes and contributors
// SPDX-License-Identifier: AGPL-3.0-or-later

/**
 * The API the interface uses to talk to the main process. The preload script exposes it as
 * `window.astro`; the interface imports these types only. Keeping it a plain typed interface
 * lets a later version serve the same calls over HTTP (cloud version) without changing the UI.
 */
import type { ObservingSite } from "@astro-night-studio/core";
import type { FramesInspection, IgnoredNight, LibraryEntry, NightFile, Settings } from "@astro-night-studio/importer";

export type { ObservingSite } from "@astro-night-studio/core";
export type { FramesInspection, IgnoredNight, LibraryEntry, NightCard, NightMode, NightStatus, Settings, SerializedSummary } from "@astro-night-studio/importer";

export interface AppInfo {
  version: string;
  configDir: string;
  /** True if the native (Rust) measurement module is used, false for the TypeScript version. */
  nativeMeasure: boolean;
  platform: string;
}

/** A night as the library list shows it. */
export type NightListItem = LibraryEntry;

/** A frame's quality, as the night chart uses it. */
export interface ChartFrame {
  timeUtc: string;
  index: number;
  smoothed: number;
  verdict: "good" | "fair" | "poor";
  fwhmArcsec: number | null;
  moonAltDeg: number;
  session: string;
}

export interface NightDetail {
  entry: NightListItem;
  /** The night's analysis without the raw measurements (lighter), or null if not analyzed yet. */
  file: Omit<NightFile, "measures" | "diagnostic"> & {
    diagnostic: Omit<NightFile["diagnostic"], "frames">;
    measureEngine: string;
  } | null;
  frames: ChartFrame[];
  /** Where the original frames are: the folders the user chose (UC03.2.4). */
  framesFolders: string[];
}

/** Progress of an analysis running in the main process. */
export interface JobEvent {
  nightId: string;
  phase: "queued" | "reading" | "measuring" | "copying" | "done" | "error";
  done: number;
  total: number;
  message?: string;
}

export interface CreateNightRequest {
  frames: string[];
  siteId: string | null;
  /** Object and time of the first frame, from the inspection: they name the night's folder. */
  objectName: string | null;
  firstFrameUtc: string;
  /** Also copy the frames into the night's lights folders (the originals stay where they are). */
  copyFrames: boolean;
  /** Folders the user dropped or chose, from the inspection: shown on the night page. */
  sources?: string[];
}

export interface AstroApi {
  info(): Promise<AppInfo>;
  listNights(): Promise<NightListItem[]>;
  getNight(id: string): Promise<NightDetail>;
  /** Reads the headers of dropped files and folders, before a night is created. */
  inspect(paths: string[]): Promise<FramesInspection>;
  /**
   * Creates the night's folder in the library (<Object>/<date>) with its analysis; the frames
   * stay where they are unless copyFrames is set. Starts the analysis.
   */
  createNight(req: CreateNightRequest): Promise<NightListItem>;
  analyze(id: string, opts?: { remeasure?: boolean }): Promise<void>;
  /** Copies the frames of a night into its lights folders; the originals are not touched. */
  copyFrames(id: string): Promise<void>;
  /**
   * Deletes a night: its folder in the library (with the frames copied into it, if any) goes
   * to the recycle bin, and the night leaves the library. Frames kept elsewhere are not touched.
   */
  removeNight(id: string): Promise<void>;
  /** Ignores a night: it leaves the catalog, no file is touched, it can come back. */
  ignoreNight(id: string): Promise<void>;
  /** Nights ignored. */
  ignoredNights(): Promise<IgnoredNight[]>;
  /** Stops ignoring a night. */
  unignoreNight(dataDir: string): Promise<void>;
  /** Picture of an object (key: catalog id, else its name), from the user's own images; data URL or null. */
  objectThumbnail(objectKey: string): Promise<string | null>;
  getSettings(): Promise<Settings>;
  saveSettings(s: Settings): Promise<Settings>;
  addSite(site: Omit<ObservingSite, "id">, makeDefault: boolean): Promise<Settings>;
  chooseFolder(): Promise<string | null>;
  chooseFiles(): Promise<string[]>;
  showInFolder(path: string): Promise<void>;
  /** Subscribes to analysis progress; returns the function that unsubscribes. */
  onJob(listener: (e: JobEvent) => void): () => void;
  /** Subscribes to library changes (a night added, analyzed, removed). */
  onLibraryChanged(listener: () => void): () => void;
  /** Path on disk of a file dropped in the window. */
  pathForFile(file: File): string;
}

/** Names of the IPC channels (main process ⇄ preload). */
export const CHANNELS = {
  info: "astro:info",
  listNights: "astro:list-nights",
  getNight: "astro:get-night",
  inspect: "astro:inspect",
  createNight: "astro:create-night",
  analyze: "astro:analyze",
  copyFrames: "astro:copy-frames",
  removeNight: "astro:remove-night",
  ignoreNight: "astro:ignore-night",
  ignoredNights: "astro:ignored-nights",
  unignoreNight: "astro:unignore-night",
  objectThumbnail: "astro:object-thumbnail",
  getSettings: "astro:get-settings",
  saveSettings: "astro:save-settings",
  addSite: "astro:add-site",
  chooseFolder: "astro:choose-folder",
  chooseFiles: "astro:choose-files",
  showInFolder: "astro:show-in-folder",
  job: "astro:job",
  libraryChanged: "astro:library-changed",
} as const;
