// SPDX-FileCopyrightText: 2026 Aurélien Revault d'Allonnes and contributors
// SPDX-License-Identifier: AGPL-3.0-or-later

import { randomUUID } from "node:crypto";
import { constants as fsConstants } from "node:fs";
import { copyFile, mkdir, readdir, readFile, rename, rm, rmdir, stat, statfs, utimes, writeFile } from "node:fs/promises";
import { basename, dirname, join, resolve, sep } from "node:path";
import type { NightSummary, Verdict } from "@astro-night-studio/core";
import { analyzeInventory, DIAGNOSTIC_VERSION, type AnalyzeOptions, type NightAnalysis } from "./analyze";
import { collectDropped, identifyNight, inventoryFromFiles, inventoryNight, isDirectory, listLibraryNights, readNightHeaders } from "./night";
import { moveLegacyOwnFiles, nightAppDir, ownFileToRead, ownFileToWrite } from "./nightFolder";
import { nightDateOf, safeFolderName } from "./plan";
import { configDir, loadSettings, NIGHT_SETTINGS_FILE, saveNightSettings, type Settings } from "./settings";
import { NIGHT_FILE, readNightFile, writeNightFile, type NightFile } from "./store";

/**
 * The library: every night the user has added, whether its frames were left where they are
 * ("referenced") or are organized in the library folder ("organized"). The index lives in the
 * user's configuration folder; each night keeps its own files (diagnostic.json, night.json) in
 * its data folder.
 */

export const LIBRARY_FILE = "library.json";
const LIBRARY_VERSION = 1;
/** Folder of the configuration directory holding the data of referenced nights. */
const REFERENCED_NIGHTS_DIR = "nights";
/**
 * List of the frames of a referenced night, kept in its data folder as well as in the index,
 * so that the index can be rebuilt if library.json is lost.
 */
export const FRAMES_FILE = "frames.json";
const FRAMES_SCHEMA = "astro-night-studio/night-frames";

interface FramesFile {
  schema: string;
  version: 1;
  id: string;
  createdAt: string;
  frames: string[];
  /** Folders the user dropped or chose when adding the night (absent for nights added before). */
  sources?: string[];
}

async function writeFramesFile(entry: LibraryEntry): Promise<void> {
  const data: FramesFile = { schema: FRAMES_SCHEMA, version: 1, id: entry.id, createdAt: entry.createdAt, frames: entry.frames ?? [] };
  if (entry.sources?.length) data.sources = entry.sources;
  const path = await ownFileToWrite(entry.dataDir, FRAMES_FILE);
  await writeFile(`${path}.tmp`, JSON.stringify(data, null, 1) + "\n", "utf8");
  await rename(`${path}.tmp`, path);
  await rm(join(entry.dataDir, FRAMES_FILE), { force: true });
}

async function readFramesFile(dir: string): Promise<FramesFile | null> {
  try {
    const data = JSON.parse(await readFile(await ownFileToRead(dir, FRAMES_FILE), "utf8")) as FramesFile;
    return data.schema === FRAMES_SCHEMA && Array.isArray(data.frames) ? data : null;
  } catch {
    return null;
  }
}

/**
 * Keeps the referenced nights and their data folders in step: writes the frames file of the
 * nights that do not have one yet, and adds back to the index the nights found in the data
 * folder but missing from it (index lost or replaced). Returns the entries added back.
 */
export async function syncReferencedNights(lib: Library): Promise<LibraryEntry[]> {
  for (const n of lib.nights) {
    if (n.mode === "referenced" && n.frames && !(await readFramesFile(n.dataDir))) await writeFramesFile(n);
  }
  const root = join(configDir(), REFERENCED_NIGHTS_DIR);
  if (!(await isDirectory(root))) return [];
  const known = new Set(lib.nights.map((n) => n.id));
  const added: LibraryEntry[] = [];
  for (const name of (await readdir(root)).sort()) {
    const dir = join(root, name);
    const saved = await readFramesFile(dir);
    if (!saved || known.has(saved.id)) continue;
    const file = await readNightFile(dir);
    const entry: LibraryEntry = {
      id: saved.id,
      mode: "referenced",
      dataDir: dir,
      frames: saved.frames,
      ...(saved.sources?.length ? { sources: saved.sources } : {}),
      createdAt: saved.createdAt,
      status: file && isCurrent(file) ? "ready" : "new",
      error: null,
      card: file ? cardFromFile(file) : null,
    };
    lib.nights.push(entry);
    added.push(entry);
  }
  return added;
}

export type NightMode = "referenced" | "organized";
export type NightStatus = "new" | "analyzing" | "ready" | "error";

/** What the library list shows of a night, kept in the index so the list opens instantly. */
export interface NightCard {
  date: string;
  objectName: string | null;
  objectId: string | null;
  instrumentName: string | null;
  siteName: string | null;
  timeZone: string;
  frameCount: number;
  sessionCount: number;
  firstFrameUtc: string;
  lastFrameUtc: string;
  totalExposureS: number;
  keptExposureS: number;
  effectiveExposureS: number;
  score10: number;
  stars5: number;
  summary: SerializedSummary;
  /** Verdict of each tenth of the night, for the small strip on the card. */
  strip: Verdict[];
}

/** NightSummary with its dates as ISO strings. */
export type SerializedSummary = {
  runs: { verdict: Verdict; startUtc: string; endUtc: string; cause: string | null }[];
  clouds: { startUtc: string; endUtc: string; untilEnd: boolean }[];
  gaps: { startUtc: string; endUtc: string }[];
  moonIlluminationPct: number;
};

export interface LibraryEntry {
  id: string;
  mode: NightMode;
  /** Folder holding the night's own files. */
  dataDir: string;
  /** Referenced nights: absolute paths of the frames. Organized nights: null (they are in dataDir). */
  frames: string[] | null;
  /** Referenced nights: the folders the user dropped or chose (a file stands for its folder). */
  sources?: string[];
  createdAt: string;
  status: NightStatus;
  error: string | null;
  card: NightCard | null;
  /** Organized nights: date and object read from the folder names, shown until the night is analyzed. */
  folder?: { date: string; object: string };
}

export interface Library {
  version: number;
  nights: LibraryEntry[];
  /**
   * Night folders the user chose to ignore: nothing is deleted, the scan of the library folder
   * skips them until they are no longer ignored.
   */
  ignored?: IgnoredNight[];
}

export interface IgnoredNight {
  dataDir: string;
  date: string | null;
  objectName: string | null;
  ignoredAt: string;
}

/** Ignores a night: it leaves the catalog, no file is touched, and its folder is no longer scanned. */
export function ignoreNight(lib: Library, id: string): IgnoredNight {
  const entry = lib.nights.find((n) => n.id === id);
  if (!entry) throw new Error(`No night ${id} in the library.`);
  const ignored: IgnoredNight = {
    dataDir: entry.dataDir,
    date: entry.card?.date ?? entry.folder?.date ?? null,
    objectName: entry.card?.objectName ?? entry.folder?.object ?? null,
    ignoredAt: new Date().toISOString(),
  };
  lib.ignored = [...(lib.ignored ?? []).filter((h) => resolve(h.dataDir) !== resolve(entry.dataDir)), ignored];
  lib.nights = lib.nights.filter((n) => n !== entry);
  return ignored;
}

/** Stops ignoring a night (its folder is found again at the next scan). */
export function unignoreNight(lib: Library, dataDir: string): void {
  lib.ignored = (lib.ignored ?? []).filter((h) => resolve(h.dataDir) !== resolve(dataDir));
}

export function libraryPath(): string {
  return join(configDir(), LIBRARY_FILE);
}

export async function loadLibrary(): Promise<Library> {
  try {
    const lib = JSON.parse(await readFile(libraryPath(), "utf8")) as Library;
    // an analysis interrupted by closing the app is to be done again
    for (const n of lib.nights) if (n.status === "analyzing") n.status = "new";
    return lib;
  } catch (e) {
    if ((e as NodeJS.ErrnoException).code === "ENOENT") return { version: LIBRARY_VERSION, nights: [] };
    throw e;
  }
}

export async function saveLibrary(lib: Library): Promise<void> {
  await mkdir(configDir(), { recursive: true });
  const path = libraryPath();
  await writeFile(`${path}.tmp`, JSON.stringify(lib, null, 1) + "\n", "utf8");
  await rename(`${path}.tmp`, path);
}

/** Date and object of a night folder named <Object>/<YYYY-MM-DD>[_n]. */
function folderInfo(dir: string): { date: string; object: string } {
  return { date: basename(dir).slice(0, 10), object: basename(dirname(dir)) };
}

/**
 * Adds to the index the night folders of the library folder it does not know yet. A folder
 * holding a frames.json is a night whose frames are elsewhere ("referenced"); any other is a
 * night whose frames are in its lights folders ("organized"). Their card comes from an
 * existing diagnostic.json. Returns the entries added.
 */
export async function syncLibraryFolder(lib: Library, settings: Settings): Promise<LibraryEntry[]> {
  if (!settings.libraryPath || !(await isDirectory(settings.libraryPath))) return [];
  // nights whose folder of the library was renamed, moved or deleted leave the index (their
  // folder, if it still exists elsewhere in the library, comes back below under its new name)
  const root = resolve(settings.libraryPath) + sep;
  const gone: LibraryEntry[] = [];
  for (const n of lib.nights) {
    if (resolve(n.dataDir).startsWith(root) && !(await isDirectory(n.dataDir))) gone.push(n);
  }
  lib.nights = lib.nights.filter((n) => !gone.includes(n));
  for (const n of lib.nights) if (!n.folder && !isAppFolder(n.dataDir)) n.folder = folderInfo(n.dataDir);
  const known = new Set(lib.nights.map((n) => resolve(n.dataDir)));
  for (const h of lib.ignored ?? []) known.add(resolve(h.dataDir));
  const added: LibraryEntry[] = [];
  for (const dir of await listLibraryNights(settings.libraryPath)) {
    await moveLegacyOwnFiles(dir, NIGHT_OWN_FILES);
    if (known.has(resolve(dir))) continue;
    const file = await readNightFile(dir);
    const saved = await readFramesFile(dir);
    // a referenced night already in the index under another folder (moved by hand): follow it
    const moved = saved && lib.nights.find((n) => n.id === saved.id);
    if (moved) {
      moved.dataDir = dir;
      moved.folder = folderInfo(dir);
      continue;
    }
    const entry: LibraryEntry = {
      id: saved?.id ?? randomUUID(),
      mode: saved ? "referenced" : "organized",
      dataDir: dir,
      frames: saved?.frames ?? null,
      ...(saved?.sources?.length ? { sources: saved.sources } : {}),
      createdAt: saved?.createdAt ?? new Date().toISOString(),
      status: file && isCurrent(file) ? "ready" : "new",
      error: null,
      card: file ? cardFromFile(file) : null,
      folder: folderInfo(dir),
    };
    lib.nights.push(entry);
    added.push(entry);
  }
  return added;
}

/** Former name of syncLibraryFolder. */
export const syncOrganizedNights = syncLibraryFolder;

/** True if the folder is in the app's own data folder (where early versions kept referenced nights). */
function isAppFolder(dir: string): boolean {
  return resolve(dir).startsWith(resolve(configDir(), REFERENCED_NIGHTS_DIR) + sep);
}

/**
 * Folder of a new night in the library: <library>/<Object>/<YYYY-MM-DD>, or <date>_2, _3… when
 * that folder already holds another night. Created empty.
 */
export async function newNightFolder(libraryRoot: string, objectName: string | null, date: string): Promise<string> {
  const parent = join(libraryRoot, safeFolderName(objectName ?? "Unknown"));
  for (let n = 1; ; n++) {
    const dir = join(parent, n === 1 ? date : `${date}_${n}`);
    if (!(await isDirectory(dir))) {
      await mkdir(dir, { recursive: true });
      return dir;
    }
    if ((await readdir(dir)).length === 0) return dir;
  }
}

/**
 * Moves the analysis files of the referenced nights kept by early versions in the app's data
 * folder to their folder in the library. Only the app's own files move; the frames do not.
 * Returns the number of nights moved.
 */
export async function relocateAppFolderNights(lib: Library, settings: Settings): Promise<number> {
  if (!settings.libraryPath || !(await isDirectory(settings.libraryPath))) return 0;
  let moved = 0;
  for (const n of lib.nights) {
    if (n.mode !== "referenced" || !isAppFolder(n.dataDir) || !n.card) continue;
    const target = await newNightFolder(settings.libraryPath, n.card.objectName, n.card.date);
    for (const name of NIGHT_OWN_FILES) {
      const from = await ownFileToRead(n.dataDir, name);
      if (await isFile(from)) await copyFile(from, await ownFileToWrite(target, name));
    }
    await rm(n.dataDir, { recursive: true, force: true });
    n.dataDir = target;
    n.folder = folderInfo(target);
    await writeFramesFile(n);
    moved++;
  }
  return moved;
}

/** Files the app writes in a night folder (never the frames). */
const NIGHT_OWN_FILES = [NIGHT_FILE, NIGHT_SETTINGS_FILE, FRAMES_FILE];

/**
 * Deletes the app's own files of a referenced night (analysis, settings, frame list) and its
 * folder if nothing else is left in it. Frames are never deleted.
 */
export async function deleteNightFiles(entry: LibraryEntry): Promise<void> {
  if (entry.mode !== "referenced") throw new Error("Only nights whose frames are elsewhere can be removed by the app.");
  // the app's subfolder holds only files the app wrote
  await rm(nightAppDir(entry.dataDir), { recursive: true, force: true });
  for (const name of NIGHT_OWN_FILES) await rm(join(entry.dataDir, name), { force: true });
  for (const dir of [entry.dataDir, dirname(entry.dataDir)]) {
    try {
      await rmdir(dir); // only succeeds if empty
    } catch {
      break;
    }
  }
}

async function isFile(p: string): Promise<boolean> {
  try {
    return (await stat(p)).isFile();
  } catch {
    return false;
  }
}

/** True if the night file was produced by the current diagnostic computation. */
export function isCurrent(file: NightFile): boolean {
  return (file.diagnosticVersion ?? 1) === DIAGNOSTIC_VERSION;
}

/**
 * Marks for analysis the nights whose diagnostic was computed by an older version of the app
 * (their stored measurements are reused, so this is fast). Returns their ids.
 */
export async function staleNights(lib: Library): Promise<string[]> {
  const out: string[] = [];
  for (const n of lib.nights) {
    if (n.status !== "ready") continue;
    const file = await readNightFile(n.dataDir);
    if (!file || !isCurrent(file)) {
      n.status = "new";
      out.push(n.id);
    }
  }
  return out;
}

/** What a set of dropped files contains, before the night is created. */
export interface FramesInspection {
  frames: string[];
  /** Folders dropped or chosen, in order, without duplicates (a file stands for its folder). */
  sources: string[];
  /** Sessions found: folder name (e.g. "lights"), full folder, frames kept. */
  sessions: { name: string; folder: string; count: number }[];
  instrumentId: string | null;
  instrumentName: string | null;
  objectName: string | null;
  objectId: string | null;
  firstFrameUtc: string | null;
  lastFrameUtc: string | null;
  /** Night date with the given time zone (evening of the night). */
  date: string | null;
  totalExposureS: number;
  /** Frames with no capture date or an unreadable header. */
  unreadable: string[];
  /** Files that are not frames (macOS "._" files, .DS_Store, previews), left aside. */
  ignoredFiles: number;
  /** Nights of the library that already hold some of these frames. */
  overlaps: { id: string; count: number }[];
  /**
   * Nights of the library of the same object whose frames were taken during the same hours:
   * most likely the same frames, copied elsewhere.
   */
  sameHours: { id: string; date: string }[];
}

/** Reads the headers of the dropped files and folders (fast: a few kilobytes per frame). */
export async function inspectFrames(paths: string[], lib: Library, timeZone: string): Promise<FramesInspection> {
  const { frames: all, ignoredFiles } = await collectDropped(paths);
  const inv = inventoryFromFiles(all, "");
  const unreadable: string[] = [];
  let infos: Awaited<ReturnType<typeof readNightHeaders>> = [];
  // a broken file must not hide the others: read them one session at a time, then one by one
  for (const s of inv.sessions) {
    try {
      infos.push(...(await readNightHeaders({ ...inv, sessions: [s] })));
    } catch {
      for (const f of s.files) {
        try {
          infos.push(...(await readNightHeaders({ ...inv, sessions: [{ ...s, files: [f] }] })));
        } catch {
          unreadable.push(f);
        }
      }
    }
  }
  infos = infos.sort((a, b) => a.timeUtc.getTime() - b.timeUtc.getTime());
  const identity = identifyNight(infos);
  const frames = infos.map((f) => f.file);
  const wanted = new Set(frames);
  const overlaps = lib.nights
    .filter((n) => n.frames)
    .map((n) => ({ id: n.id, count: n.frames!.filter((f) => wanted.has(f)).length }))
    .filter((o) => o.count > 0);
  const first = infos[0]?.timeUtc.getTime();
  const last = infos[infos.length - 1]?.timeUtc.getTime();
  const sameHours =
    first === undefined || last === undefined
      ? []
      : lib.nights
          .filter((n) => n.card && n.card.objectId === identity.objectId && !overlaps.some((o) => o.id === n.id))
          .filter((n) => Date.parse(n.card!.firstFrameUtc) <= last && Date.parse(n.card!.lastFrameUtc) >= first)
          .map((n) => ({ id: n.id, date: n.card!.date }));
  const sources: string[] = [];
  for (const p of paths) {
    const folder = (await isDirectory(p)) ? resolve(p) : dirname(resolve(p));
    if (!sources.includes(folder)) sources.push(folder);
  }
  return {
    frames,
    sources,
    sessions: inv.sessions.map((s) => ({ name: s.name, folder: s.dir, count: s.files.filter((f) => wanted.has(f)).length })).filter((s) => s.count > 0),
    instrumentId: identity.instrument?.id ?? null,
    instrumentName: identity.instrument?.name ?? null,
    objectName: identity.objectName,
    objectId: identity.objectId,
    firstFrameUtc: infos[0]?.timeUtc.toISOString() ?? null,
    lastFrameUtc: infos[infos.length - 1]?.timeUtc.toISOString() ?? null,
    date: infos[0] ? nightDateOf(infos[0].timeUtc, timeZone) : null,
    totalExposureS: infos.reduce((s, f) => s + f.exposureS, 0),
    unreadable,
    ignoredFiles,
    overlaps,
    sameHours,
  };
}

/**
 * Where a night's frames are (UC03.2.4): the folders the user chose; for nights added before
 * they were recorded, the folder holding all their frames; for frames in the library, the night
 * folder.
 */
export function framesFolders(entry: Pick<LibraryEntry, "mode" | "dataDir" | "frames" | "sources">): string[] {
  if (entry.mode === "organized" || !entry.frames?.length) return [entry.dataDir];
  if (entry.sources?.length) return [...entry.sources];
  let common = dirname(entry.frames[0]!);
  for (const f of entry.frames) {
    while (!(dirname(f) + sep).toLowerCase().startsWith((common + sep).toLowerCase()) && dirname(common) !== common) common = dirname(common);
  }
  return [common];
}

/**
 * Creates a night whose frames stay where they are: its folder is created in the library
 * (<Object>/<date>) with the list of its frames; nothing is copied. The analysis is started
 * separately.
 */
export async function addReferencedNight(
  lib: Library,
  frames: string[],
  siteId: string | null,
  place: { libraryRoot: string; objectName: string | null; date: string; sources?: string[] },
): Promise<LibraryEntry> {
  if (!frames.length) throw new Error("No frames to add.");
  const dataDir = await newNightFolder(place.libraryRoot, place.objectName, place.date);
  if (siteId) await saveNightSettings(dataDir, { siteId });
  const entry: LibraryEntry = {
    id: randomUUID(),
    mode: "referenced",
    dataDir,
    frames: [...frames].sort(),
    ...(place.sources?.length ? { sources: [...place.sources] } : {}),
    createdAt: new Date().toISOString(),
    status: "new",
    error: null,
    card: null,
    folder: folderInfo(dataDir),
  };
  await writeFramesFile(entry);
  lib.nights.push(entry);
  return entry;
}

/**
 * Copies the frames of a referenced night into its folder: one lights folder per session
 * (lights, lights_2…, in time order). The originals are never moved or changed. File dates
 * are kept, so the stored measurements stay valid; the night then becomes an organized night.
 */
export async function copyFramesIntoLibrary(entry: LibraryEntry, onProgress?: (done: number, total: number) => void): Promise<void> {
  if (entry.mode !== "referenced" || !entry.frames?.length) throw new Error("This night has no frames to copy.");
  const frames = entry.frames;
  const file = await readNightFile(entry.dataDir);

  // sessions = source folders, in the order they were taken
  const timeOf = new Map(file?.measures.frames.map((m) => [m.file, Date.parse(m.timeUtc)]) ?? []);
  const groups = inventoryFromFiles(frames, entry.dataDir).sessions;
  const first = (s: { files: string[] }) => Math.min(...s.files.map((f) => timeOf.get(f) ?? Infinity));
  groups.sort((a, b) => first(a) - first(b) || a.dir.localeCompare(b.dir));
  const plan = groups.map((g, i) => ({ oldName: g.name, name: i === 0 ? "lights" : `lights_${i + 1}`, files: g.files }));

  // nothing must be overwritten, and the disk must have room for every frame
  for (const p of plan) {
    const dir = join(entry.dataDir, p.name);
    if ((await isDirectory(dir)) && (await readdir(dir)).length) throw new Error(`${dir} already holds files.`);
  }
  const sizes = await Promise.all(frames.map(async (f) => (await stat(f)).size));
  const needed = sizes.reduce((a, b) => a + b, 0);
  const fsStat = await statfs(entry.dataDir);
  const free = fsStat.bavail * fsStat.bsize;
  if (free < needed * 1.02) {
    const gb = (v: number) => (v / 1e9).toFixed(1);
    throw new Error(`Not enough disk space: ${gb(needed)} GB needed, ${gb(free)} GB free.`);
  }

  const newPath = new Map<string, { rel: string; session: string }>();
  let done = 0;
  for (const p of plan) {
    const dir = join(entry.dataDir, p.name);
    await mkdir(dir, { recursive: true });
    for (const src of p.files) {
      const dst = join(dir, basename(src));
      await copyFile(src, dst, fsConstants.COPYFILE_EXCL);
      const st = await stat(src);
      await utimes(dst, st.atime, st.mtime);
      newPath.set(src, { rel: `${p.name}/${basename(src)}`, session: p.name });
      onProgress?.(++done, frames.length);
    }
  }

  // the stored analysis now refers to the copies (same sizes and dates: measurements reused)
  if (file) {
    for (const m of file.measures.frames) {
      const n = newPath.get(m.file);
      if (n) Object.assign(m, { file: n.rel, session: n.session });
    }
    for (const f of file.diagnostic.frames) f.file = newPath.get(f.file)?.rel ?? f.file;
    for (const s of file.diagnostic.sessions) s.name = plan.find((p) => p.oldName === s.name)?.name ?? s.name;
    await writeNightFile(entry.dataDir, file);
  }
  await rm(join(nightAppDir(entry.dataDir), FRAMES_FILE), { force: true });
  entry.mode = "organized";
  entry.frames = null;
}

/** Analyzes a night of the library and updates its card. */
export async function analyzeEntry(entry: LibraryEntry, opts: AnalyzeOptions = {}): Promise<NightAnalysis> {
  const inventory = entry.mode === "referenced" ? inventoryFromFiles(entry.frames ?? [], entry.dataDir) : await inventoryNight(entry.dataDir);
  const analysis = await analyzeInventory(inventory, { settings: opts.settings ?? (await loadSettings()), ...opts });
  if (analysis.kind === "raw-frames") {
    const file = await readNightFile(entry.dataDir);
    if (file) entry.card = cardFromFile(file);
  }
  return analysis;
}

/** Card of a night from its diagnostic.json. */
export function cardFromFile(file: NightFile): NightCard {
  const d = file.diagnostic;
  const frames = d.frames;
  const strip: Verdict[] = [];
  if (frames.length) {
    const t0 = Date.parse(frames[0]!.timeUtc);
    const t1 = Date.parse(frames[frames.length - 1]!.timeUtc);
    const rank: Record<Verdict, number> = { good: 0, fair: 1, poor: 2 };
    for (let i = 0; i < 10; i++) {
      const lo = t0 + ((t1 - t0) * i) / 10;
      const hi = t0 + ((t1 - t0) * (i + 1)) / 10;
      const inSlice = frames.filter((f) => {
        const t = Date.parse(f.timeUtc);
        return t >= lo && (i === 9 ? t <= hi : t < hi);
      });
      // the most frequent verdict of the slice; ties go to the worse one
      const count = { good: 0, fair: 0, poor: 0 };
      for (const f of inSlice) count[f.verdict as Verdict]++;
      const best = (Object.keys(count) as Verdict[]).sort((a, b) => count[b] - count[a] || rank[b] - rank[a])[0]!;
      strip.push(inSlice.length ? best : "poor");
    }
  }
  const sessions = new Set(file.measures.frames.map((m) => m.session));
  return {
    date: file.night.date,
    objectName: file.object.name,
    objectId: file.object.catalogId,
    instrumentName: file.instrument?.name ?? null,
    siteName: file.site.name,
    timeZone: file.site.timeZone,
    frameCount: d.sessions.reduce((n, s) => n + s.frames, 0),
    sessionCount: sessions.size,
    firstFrameUtc: frames[0]?.timeUtc ?? "",
    lastFrameUtc: frames[frames.length - 1]?.timeUtc ?? "",
    totalExposureS: d.totalExposureS,
    keptExposureS: d.keptExposureS,
    effectiveExposureS: d.effectiveExposureS,
    score10: d.score.score10,
    stars5: d.score.stars5,
    summary: d.summary as unknown as SerializedSummary,
    strip,
  };
}

/** NightSummary with real dates, from its stored form. */
export function parseSummary(s: SerializedSummary): NightSummary {
  return {
    runs: s.runs.map((r) => ({ ...r, startUtc: new Date(r.startUtc), endUtc: new Date(r.endUtc) })),
    clouds: s.clouds.map((c) => ({ ...c, startUtc: new Date(c.startUtc), endUtc: new Date(c.endUtc) })),
    gaps: s.gaps.map((g) => ({ startUtc: new Date(g.startUtc), endUtc: new Date(g.endUtc) })),
    moonIlluminationPct: s.moonIlluminationPct,
  } as unknown as NightSummary;
}
