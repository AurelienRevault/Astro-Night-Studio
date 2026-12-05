// SPDX-FileCopyrightText: 2026 Aurélien Revault d'Allonnes and contributors
// SPDX-License-Identifier: AGPL-3.0-or-later

import { rmdir } from "node:fs/promises";
import { dirname, join } from "node:path";
import { siteIdOf, type ObservingSite } from "@astro-night-studio/core";
import {
  addReferencedNight,
  analyzeEntry,
  framesFolders,
  configDir,
  getMeasurer,
  inspectFrames,
  loadLibrary,
  loadSettings,
  readNightFile,
  saveLibrary,
  saveSettings,
  staleNights,
  syncLibraryFolder,
  syncReferencedNights,
  copyFramesIntoLibrary,
  isDirectory,
  nightThumbnail,
  ignoreNight,
  unignoreNight,
  type IgnoredNight,
  nightDateOf,
  relocateAppFolderNights,
  upsertSite,
  type FramesInspection,
  type Library,
  type LibraryEntry,
  type Settings,
} from "@astro-night-studio/importer";
import type { ChartFrame, CreateNightRequest, JobEvent, NightDetail } from "./api";

/**
 * Everything the app does with the library, independent of Electron (so it can be tested,
 * and served over HTTP later). Analyses run one at a time, in the order they were asked.
 */
export class LibraryService {
  private lib: Library = { version: 1, nights: [] };
  private settings!: Settings;
  private queue: { id: string; kind: "analyze" | "copy" }[] = [];
  private running = false;

  constructor(
    private readonly emitJob: (e: JobEvent) => void,
    private readonly emitChanged: () => void,
  ) {}

  async start(): Promise<void> {
    this.settings = await loadSettings();
    this.lib = await loadLibrary();
    // referenced nights found in the data folder but missing from the index are added back
    for (const n of await syncReferencedNights(this.lib)) if (n.status === "new") this.enqueue(n.id);
    // nights kept by early versions in the app's data folder move to the library folder
    if (await relocateAppFolderNights(this.lib, this.settings)) await saveLibrary(this.lib);
    await this.refreshOrganized();
    if ((await staleNights(this.lib)).length) await saveLibrary(this.lib);
    // nights added but never analyzed (new, or interrupted by closing the app)
    for (const n of this.lib.nights) if (n.status === "new") this.enqueue(n.id);
  }

  /** Picks up night folders added to the library folder since the last start. */
  async refreshOrganized(): Promise<void> {
    const added = await syncLibraryFolder(this.lib, this.settings);
    // saved even with nothing added: the sync may also have completed older entries
    await saveLibrary(this.lib);
    for (const n of added) if (n.status === "new") this.enqueue(n.id);
    if (added.length) this.emitChanged();
  }

  list(): LibraryEntry[] {
    const date = (n: LibraryEntry) => n.card?.date ?? n.folder?.date ?? n.createdAt.slice(0, 10);
    return [...this.lib.nights].sort((a, b) => date(b).localeCompare(date(a)));
  }

  private entry(id: string): LibraryEntry {
    const e = this.lib.nights.find((n) => n.id === id);
    if (!e) throw new Error(`No night ${id} in the library.`);
    return e;
  }

  async get(id: string): Promise<NightDetail> {
    const entry = this.entry(id);
    const file = await readNightFile(entry.dataDir);
    const folders = framesFolders(entry);
    if (!file) return { entry, file: null, frames: [], framesFolders: folders };
    const sessionOf = new Map(file.measures.frames.map((m) => [m.file, m.session]));
    const frames: ChartFrame[] = file.diagnostic.frames.map((f) => ({
      timeUtc: f.timeUtc,
      index: f.index,
      smoothed: f.smoothed,
      verdict: f.verdict as ChartFrame["verdict"],
      fwhmArcsec: f.fwhmArcsec,
      moonAltDeg: f.moonAltDeg,
      session: sessionOf.get(f.file) ?? "",
    }));
    const { measures, diagnostic, ...rest } = file;
    const { frames: _, ...diag } = diagnostic;
    return { entry, file: { ...rest, diagnostic: diag, measureEngine: measures.engine }, frames, framesFolders: folders };
  }

  inspect(paths: string[]): Promise<FramesInspection> {
    const site = this.settings.sites.find((s) => s.id === this.settings.defaultSiteId);
    return inspectFrames(paths, this.lib, site?.timeZone ?? Intl.DateTimeFormat().resolvedOptions().timeZone);
  }

  async create(req: CreateNightRequest): Promise<LibraryEntry> {
    const root = this.settings.libraryPath;
    if (!root) throw new Error("library-folder-missing");
    // the folder is named after the evening of the night, at the night's site
    const site = this.settings.sites.find((s) => s.id === (req.siteId ?? this.settings.defaultSiteId));
    const date = nightDateOf(new Date(req.firstFrameUtc), site?.timeZone ?? Intl.DateTimeFormat().resolvedOptions().timeZone);
    const entry = await addReferencedNight(this.lib, req.frames, req.siteId, { libraryRoot: root, objectName: req.objectName, date, sources: req.sources });
    await saveLibrary(this.lib);
    this.emitChanged();
    this.enqueue(entry.id);
    if (req.copyFrames) this.enqueueCopy(entry.id);
    return entry;
  }

  enqueue(id: string, remeasure = false): void {
    if (this.queue.some((j) => j.id === id && j.kind === "analyze")) return;
    this.queue.push({ id, kind: "analyze" });
    if (remeasure) this.remeasure.add(id);
    this.emitJob({ nightId: id, phase: "queued", done: 0, total: 0 });
    void this.run();
  }

  /** Copies the frames of a referenced night into its lights folders (after any analysis queued). */
  enqueueCopy(id: string): void {
    if (this.queue.some((j) => j.id === id && j.kind === "copy")) return;
    this.queue.push({ id, kind: "copy" });
    this.emitJob({ nightId: id, phase: "queued", done: 0, total: 0 });
    void this.run();
  }

  private readonly remeasure = new Set<string>();

  private async copy(entry: LibraryEntry): Promise<void> {
    try {
      await copyFramesIntoLibrary(entry, (done, total) => this.emitJob({ nightId: entry.id, phase: "copying", done, total }));
      await saveLibrary(this.lib);
      this.emitJob({ nightId: entry.id, phase: "done", done: 1, total: 1 });
      // the measurements are reused: this only rebuilds the analysis for the new paths
      this.enqueue(entry.id);
    } catch (e) {
      this.emitJob({ nightId: entry.id, phase: "error", done: 0, total: 0, message: e instanceof Error ? e.message : String(e) });
    }
    this.emitChanged();
  }

  private async run(): Promise<void> {
    if (this.running) return;
    this.running = true;
    try {
      while (this.queue.length) {
        const job = this.queue.shift()!;
        const id = job.id;
        const entry = this.lib.nights.find((n) => n.id === id);
        if (!entry) continue;
        if (job.kind === "copy") {
          await this.copy(entry);
          continue;
        }
        entry.status = "analyzing";
        entry.error = null;
        this.emitChanged();
        this.emitJob({ nightId: id, phase: "reading", done: 0, total: 0 });
        try {
          const a = await analyzeEntry(entry, {
            settings: this.settings,
            remeasure: this.remeasure.delete(id),
            onProgress: (done, total) => this.emitJob({ nightId: id, phase: "measuring", done, total }),
          });
          if (a.kind === "raw-frames") entry.status = "ready";
          else {
            entry.status = "error";
            entry.error = a.kind === "empty" ? "no-frames" : "vendor-stack-only";
          }
          this.emitJob({ nightId: id, phase: "done", done: 1, total: 1 });
        } catch (e) {
          entry.status = "error";
          entry.error = e instanceof Error ? e.message : String(e);
          this.emitJob({ nightId: id, phase: "error", done: 0, total: 0, message: entry.error });
        }
        await saveLibrary(this.lib);
        this.emitChanged();
      }
    } finally {
      this.running = false;
    }
  }

  /**
   * Deletes a night: its folder in the library goes to the system's recycle bin (it can be
   * restored from there), and the night leaves the index. For a night whose frames are
   * elsewhere, the original frames are not touched. A night whose folder no longer exists
   * simply leaves the index.
   */
  async remove(id: string, toTrash: (path: string) => Promise<void>): Promise<void> {
    const entry = this.entry(id);
    if (this.queue.some((j) => j.id === id) || entry.status === "analyzing") throw new Error("This night is busy; wait for the end of the analysis or copy.");
    if (await isDirectory(entry.dataDir)) {
      await toTrash(entry.dataDir);
      // the object folder goes too if this was its last night (and it holds nothing else)
      await rmdir(dirname(entry.dataDir)).catch(() => undefined);
    }
    this.lib.nights = this.lib.nights.filter((n) => n !== entry);
    await saveLibrary(this.lib);
    this.emitChanged();
  }

  /** Ignores a night: it leaves the catalog; no file is touched. */
  async ignore(id: string): Promise<void> {
    if (this.queue.some((j) => j.id === id)) throw new Error("This night is busy; wait for the end of the analysis or copy.");
    ignoreNight(this.lib, id);
    await saveLibrary(this.lib);
    this.emitChanged();
  }

  ignored(): IgnoredNight[] {
    return this.lib.ignored ?? [];
  }

  /** Stops ignoring a night: it comes back in the catalog. */
  async unignore(dataDir: string): Promise<void> {
    unignoreNight(this.lib, dataDir);
    await this.refreshOrganized();
    await saveLibrary(this.lib);
    this.emitChanged();
  }

  /** Thumbnails are made one at a time (each reads a large image). */
  private thumbnailChain: Promise<unknown> = Promise.resolve();

  /**
   * Picture of an object for the object view: the thumbnail of its best night that has an
   * image in its folder (best score first). JPEG as a data URL, or null.
   */
  objectThumbnail(objectKey: string): Promise<string | null> {
    const nights = this.lib.nights
      .filter((n) => objectKeyOf(n) === objectKey)
      .sort((a, b) => (b.card?.score10 ?? -1) - (a.card?.score10 ?? -1));
    const job = this.thumbnailChain.then(async () => {
      for (const n of nights) {
        try {
          const jpeg = await nightThumbnail(n.dataDir);
          if (jpeg) return `data:image/jpeg;base64,${jpeg.toString("base64")}`;
        } catch {
          // an unreadable image: try the next night
        }
      }
      return null;
    });
    this.thumbnailChain = job.catch(() => undefined);
    return job;
  }

  getSettings(): Settings {
    return this.settings;
  }

  async saveSettings(s: Settings): Promise<Settings> {
    const libraryChanged = s.libraryPath !== this.settings.libraryPath;
    this.settings = s;
    await saveSettings(s);
    if (libraryChanged) await this.refreshOrganized();
    return s;
  }

  async addSite(site: Omit<ObservingSite, "id">, makeDefault: boolean): Promise<Settings> {
    const next = upsertSite(this.settings, { ...site, id: siteIdOf(site.name) }, makeDefault);
    return this.saveSettings(next);
  }

  measureEngine(): boolean {
    return getMeasurer().native;
  }

  /** Folder of the app's own data, for the settings screen. */
  dataFolder(): string {
    return join(configDir());
  }
}

/** Key grouping the nights of one object: catalog id, else the name read from the frames or the folder. */
export function objectKeyOf(n: LibraryEntry): string {
  return n.card?.objectId ?? n.card?.objectName ?? n.folder?.object ?? "?";
}
