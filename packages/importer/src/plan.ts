// SPDX-FileCopyrightText: 2026 Aurélien Revault d'Allonnes and contributors
// SPDX-License-Identifier: AGPL-3.0-or-later

import { readdir } from "node:fs/promises";
import { basename, join } from "node:path";
import { resolveObject } from "@astro-night-studio/catalog";
import { detectInstrument } from "@astro-night-studio/instruments";
import { parseFitsDate, readFitsHeader } from "./fitsHeader";
import { isDirectory } from "./night";

const FITS_FILE = /\.(fits?|fts)$/i;

export interface ImportStep {
  /** Folder of frames to import. */
  source: string;
  /** Destination folder in the library (…/<Object>/<YYYY-MM-DD>/lights[_n]). */
  destination: string;
  objectFolder: string;
  nightDate: string;
  sessionName: string;
  frames: number;
  startUtc: Date;
  endUtc: Date;
  instrument: string | null;
}

/** Folder name safe for Siril: no accents, spaces or special characters. */
export function safeFolderName(name: string): string {
  return (
    name
      .normalize("NFD")
      .replace(/[̀-ͯ]/g, "")
      .replace(/[^A-Za-z0-9+_-]+/g, "")
      .slice(0, 40) || "Unknown"
  );
}

/**
 * Date of the night: the local date of the evening it starts.
 * A frame taken at 1:30 am on the 6th belongs to the night of the 5th.
 */
export function nightDateOf(timeUtc: Date, timeZone: string): string {
  const shifted = new Date(timeUtc.getTime() - 12 * 3_600_000);
  return new Intl.DateTimeFormat("en-CA", { timeZone, year: "numeric", month: "2-digit", day: "2-digit" }).format(shifted);
}

async function existingSessions(dir: string): Promise<number> {
  if (!(await isDirectory(dir))) return 0;
  return (await readdir(dir)).filter((n) => /^lights(?:_\d+)?$/i.test(n)).length;
}

/**
 * Prepares the import of frame folders copied from the instrument: object, night, session name.
 * Moves nothing: returns the plan, which the app shows before running it.
 */
export async function planImport(sources: string[], nightsRoot: string, timeZone: string): Promise<ImportStep[]> {
  const found: Omit<ImportStep, "destination" | "sessionName">[] = [];
  for (const source of sources) {
    const files = (await readdir(source)).filter((f) => FITS_FILE.test(f)).sort();
    if (files.length === 0) continue;
    const first = await readFitsHeader(join(source, files[0]!));
    const last = await readFitsHeader(join(source, files[files.length - 1]!));
    const start = parseFitsDate(first["DATE-OBS"]);
    const endStart = parseFitsDate(last["DATE-OBS"]);
    if (!start || !endStart) throw new Error(`Missing capture date (DATE-OBS) in ${source}`);
    const objectName = typeof first["OBJECT"] === "string" && first["OBJECT"] ? first["OBJECT"] : basename(source);
    found.push({
      source,
      objectFolder: safeFolderName(resolveObject(objectName)?.id ?? objectName),
      nightDate: nightDateOf(start, timeZone),
      frames: files.length,
      startUtc: start,
      endUtc: new Date(endStart.getTime() + Number(last["EXPOSURE"] ?? 0) * 1000),
      instrument: detectInstrument(first)?.name ?? null,
    });
  }
  found.sort((a, b) => a.startUtc.getTime() - b.startUtc.getTime());

  const counters = new Map<string, number>();
  const plan: ImportStep[] = [];
  for (const f of found) {
    const nightDir = join(nightsRoot, f.objectFolder, f.nightDate);
    const n = (counters.get(nightDir) ?? (await existingSessions(nightDir))) + 1;
    counters.set(nightDir, n);
    const sessionName = n === 1 ? "lights" : `lights_${n}`;
    plan.push({ ...f, sessionName, destination: join(nightDir, sessionName) });
  }
  return plan;
}
