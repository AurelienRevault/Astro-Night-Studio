// SPDX-FileCopyrightText: 2026 Aurélien Revault d'Allonnes and contributors
// SPDX-License-Identifier: AGPL-3.0-or-later

import type { Dirent } from "node:fs";
import { readdir, stat } from "node:fs/promises";
import { basename, dirname, join } from "node:path";
import { resolveObject } from "@astro-night-studio/catalog";
import type { FrameHeaderInfo } from "@astro-night-studio/core";
import { detectInstrument, type FitsHeader, type InstrumentProfile } from "@astro-night-studio/instruments";
import { parseFitsDate, readFitsHeader } from "./fitsHeader";

const SESSION_DIR = /^lights(?:_(\d+))?$/i;
const FITS_FILE = /\.(fits?|fts)$/i;

/**
 * True for a raw frame file name. macOS leaves a 4 KB "._<name>" file next to every file copied
 * on a non-Apple disk, with the same .fits extension: it is not a frame (UC01.1.4).
 */
export function isFrameFile(name: string): boolean {
  const base = basename(name);
  return FITS_FILE.test(base) && !base.startsWith("._");
}

/** Stacked image produced by the instrument (Vespera export), used when there are no FITS frames. */
const VENDOR_STACK = /^00_.*vespera.*\.tiff?$/i;
const STEP_FILE = /^(\d\d)[a-z]?_.+\.(fit|fits|tiff?|png|jpe?g)$/i;

export interface SessionFrames {
  name: string;
  dir: string;
  files: string[];
}

export interface NightFrameInfo extends FrameHeaderInfo {
  tempC: number | null;
  header: FitsHeader;
  /** File size and modification time, to know whether a stored measurement is still valid. */
  sizeBytes: number;
  mtimeMs: number;
}

export interface NightInventory {
  /** Folder holding the night's own files (diagnostic.json, night.json). */
  dir: string;
  /**
   * Folder the frame paths are stored relative to: the night folder for a night organized in
   * the library, null for a night whose frames are referenced where they are (absolute paths).
   */
  baseDir: string | null;
  /** Night date (YYYY-MM-DD, evening of the night), or "" if it is to be read from the frames. */
  date: string;
  /** Object folder name. */
  objectFolder: string;
  sessions: SessionFrames[];
  /** Stacked image provided by the instrument when there are no FITS frames. */
  vendorStack: string | null;
  /** Processing files already present (00_…, 01_…). */
  stepFiles: string[];
  /** Siril registration summary file, if any. */
  seqFile: string | null;
}

function sessionOrder(name: string): number {
  const m = SESSION_DIR.exec(name);
  return m?.[1] ? Number(m[1]) : 1;
}

/** Inventory of a night folder: frame sessions and files already produced. Reads no frame. */
export async function inventoryNight(dir: string): Promise<NightInventory> {
  const entries = await readdir(dir, { withFileTypes: true });
  const sessions: SessionFrames[] = [];
  for (const e of entries) {
    if (!SESSION_DIR.test(e.name) || !(await isDirectoryEntry(dir, e))) continue;
    const sdir = join(dir, e.name);
    const files = (await readdir(sdir)).filter(isFrameFile).sort().map((f) => join(sdir, f));
    sessions.push({ name: e.name, dir: sdir, files });
  }
  sessions.sort((a, b) => sessionOrder(a.name) - sessionOrder(b.name));
  const files = entries.filter((e) => e.isFile()).map((e) => e.name);
  return {
    dir,
    baseDir: dir,
    date: /^\d{4}-\d{2}-\d{2}(_\d+)?$/.test(basename(dir)) ? basename(dir).slice(0, 10) : "",
    objectFolder: basename(join(dir, "..")),
    sessions,
    vendorStack: files.find((f) => VENDOR_STACK.test(f)) ?? null,
    stepFiles: files.filter((f) => STEP_FILE.test(f)).sort(),
    seqFile: files.find((f) => /\.seq$/i.test(f)) ?? null,
  };
}

/** Reads the headers of every frame (fast: a few kilobytes per file). */
export async function readNightHeaders(inv: NightInventory, concurrency = 32): Promise<NightFrameInfo[]> {
  const jobs = inv.sessions.flatMap((s) => s.files.map((file) => ({ file, session: s.name })));
  const out: NightFrameInfo[] = new Array(jobs.length);
  let next = 0;
  async function worker() {
    while (next < jobs.length) {
      const i = next++;
      const job = jobs[i]!;
      const [header, st] = await Promise.all([readFitsHeader(job.file), stat(job.file)]);
      const time = parseFitsDate(header["DATE-OBS"]);
      if (!time) throw new Error(`Missing capture date (DATE-OBS) in ${job.file}`);
      out[i] = {
        file: job.file,
        session: job.session,
        timeUtc: time,
        exposureS: Number(header["EXPOSURE"] ?? header["EXPTIME"] ?? 0),
        tempC: typeof header["TEMP"] === "number" ? header["TEMP"] : null,
        header,
        sizeBytes: st.size,
        mtimeMs: Math.round(st.mtimeMs),
      };
    }
  }
  await Promise.all(Array.from({ length: Math.min(concurrency, jobs.length) }, worker));
  return out.sort((a, b) => a.timeUtc.getTime() - b.timeUtc.getTime());
}

export interface NightIdentity {
  instrument: InstrumentProfile | null;
  /** Object name read from the header. */
  objectName: string | null;
  /** Catalog identifier, if the object is known. */
  objectId: string | null;
}

export function identifyNight(frames: NightFrameInfo[]): NightIdentity {
  const header = frames[0]?.header;
  if (!header) return { instrument: null, objectName: null, objectId: null };
  const objectName = typeof header["OBJECT"] === "string" && header["OBJECT"] ? header["OBJECT"] : null;
  return {
    instrument: detectInstrument(header),
    objectName,
    objectId: objectName ? resolveObject(objectName)?.id ?? null : null,
  };
}

/** Picks `perSession` evenly spaced frames in each session (always including the first and last). */
export function sampleFrames<T extends { session: string }>(frames: T[], perSession: number): T[] {
  const by = new Map<string, T[]>();
  for (const f of frames) by.set(f.session, [...(by.get(f.session) ?? []), f]);
  const out: T[] = [];
  for (const list of by.values()) {
    if (list.length <= perSession) {
      out.push(...list);
      continue;
    }
    const idx = new Set<number>();
    for (let i = 0; i < perSession; i++) idx.add(Math.round((i * (list.length - 1)) / (perSession - 1)));
    out.push(...[...idx].sort((a, b) => a - b).map((i) => list[i]!));
  }
  return out;
}

/** Lists the night folders of a library organized as <root>/<Object>/<YYYY-MM-DD>. */
export async function listLibraryNights(root: string): Promise<string[]> {
  const nights: string[] = [];
  for (const obj of await readdir(root, { withFileTypes: true })) {
    if (!(await isDirectoryEntry(root, obj))) continue;
    for (const n of await readdir(join(root, obj.name), { withFileTypes: true })) {
      // <YYYY-MM-DD>, or <YYYY-MM-DD>_2… for a second night of the same object on the same date
      if (/^\d{4}-\d{2}-\d{2}(_\d+)?$/.test(n.name) && (await isDirectoryEntry(join(root, obj.name), n))) nights.push(join(root, obj.name, n.name));
    }
  }
  return nights.sort();
}

/** A directory entry that is a folder, or a symbolic link / junction pointing to one. */
async function isDirectoryEntry(parent: string, e: Dirent): Promise<boolean> {
  if (e.isDirectory()) return true;
  return e.isSymbolicLink() && (await isDirectory(join(parent, e.name)));
}

export async function isDirectory(p: string): Promise<boolean> {
  try {
    return (await stat(p)).isDirectory();
  } catch {
    return false;
  }
}

/** FITS frames among the given paths; folders are searched recursively. Sorted, no duplicates. */
export async function collectFrames(paths: string[]): Promise<string[]> {
  return (await collectDropped(paths)).frames;
}

/**
 * FITS frames among the given paths, and the number of other files met (macOS "._" files,
 * .DS_Store, previews…), which are left aside.
 */
export async function collectDropped(paths: string[]): Promise<{ frames: string[]; ignoredFiles: number }> {
  const found = new Set<string>();
  const ignored = new Set<string>();
  async function visit(p: string, depth: number) {
    let st;
    try {
      st = await stat(p);
    } catch {
      return;
    }
    if (st.isFile()) {
      if (isFrameFile(p)) found.add(p);
      else ignored.add(p);
      return;
    }
    if (!st.isDirectory() || depth > 6) return;
    for (const e of await readdir(p)) await visit(join(p, e), depth + 1);
  }
  for (const p of paths) await visit(p, 0);
  return { frames: [...found].sort(), ignoredFiles: ignored.size };
}

/**
 * Inventory of a night whose frames stay where they are. Sessions are the folders the frames
 * come from (a Vespera session is one folder); `dir` holds the night's own files.
 */
export function inventoryFromFiles(files: string[], dir: string): NightInventory {
  const byFolder = new Map<string, string[]>();
  for (const f of files) {
    const folder = dirname(f);
    byFolder.set(folder, [...(byFolder.get(folder) ?? []), f]);
  }
  const used = new Map<string, number>();
  const sessions: SessionFrames[] = [...byFolder.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([folder, list]) => {
      // session names must be unique: two folders may have the same name (lights, lights)
      const base = basename(folder) || "lights";
      const n = (used.get(base) ?? 0) + 1;
      used.set(base, n);
      return { name: n === 1 ? base : `${base}_${n}`, dir: folder, files: [...list].sort() };
    });
  return { dir, baseDir: null, date: "", objectFolder: "", sessions, vendorStack: null, stepFiles: [], seqFile: null };
}
