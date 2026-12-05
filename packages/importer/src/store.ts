// SPDX-FileCopyrightText: 2026 Aurélien Revault d'Allonnes and contributors
// SPDX-License-Identifier: AGPL-3.0-or-later

/**
 * Night analysis file: diagnostic.json, in the night folder.
 *
 * Two parts:
 * - `measures`: raw measurements of every frame (expensive: pixels must be read),
 *   with the file size and date to know whether they are still valid;
 * - `diagnostic`: everything derived from the measurements (score, events, curve),
 *   recomputed without reading the frames again when the site or the scoring change.
 *
 * Contains no user-facing text: the app renders it in the user's language.
 */
import { readFile, rename, rm, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { ownFileToRead, ownFileToWrite } from "./nightFolder";
import type { NightDiagnostic, SiteSource } from "@astro-night-studio/core";

export const NIGHT_FILE = "diagnostic.json";
export const NIGHT_FILE_SCHEMA = "astro-night-studio/night-diagnostic";
/** Schema name used by early development versions (same content). */
const LEGACY_SCHEMAS = ["astro-app/night-diagnostic"];
export const NIGHT_FILE_VERSION = 4;

export interface StoredMeasure {
  /** Path relative to the night folder, with "/" (e.g. "lights_2/img-0001.fits"). */
  file: string;
  session: string;
  /** Exposure start, ISO 8601 UTC. */
  timeUtc: string;
  exposureS: number;
  tempC: number | null;
  sizeBytes: number;
  mtimeMs: number;
  skyAdu: number;
  noise: number;
  stars: number;
  /** Median star FWHM, in pixels (null if no star could be measured). */
  fwhmPx: number | null;
  /** Median star elongation (null if no star could be measured). */
  elongation: number | null;
  /** Brightest stars, [x, y] in pixels, used to align the frames. */
  starXY: [number, number][];
}

export interface StoredFrameQuality {
  file: string;
  timeUtc: string;
  index: number;
  smoothed: number;
  transparency: number;
  weight: number;
  skyExcessAdu: number;
  moonAltDeg: number;
  sunAltDeg: number;
  verdict: string;
  fwhmArcsec: number | null;
  elongation: number | null;
  alignment: { rotationDeg: number; dx: number; dy: number } | null;
}

/** Dates as ISO 8601 strings, recursively, for JSON storage. */
type Serialized<T> = T extends Date ? string : T extends (infer U)[] ? Serialized<U>[] : T extends object ? { [K in keyof T]: Serialized<T[K]> } : T;

export interface NightFile {
  schema: string;
  version: number;
  generatedAt: string;
  /** Version of the diagnostic computation (see DIAGNOSTIC_VERSION); absent in early files. */
  diagnosticVersion?: number;
  night: { date: string; objectFolder: string };
  instrument: { id: string; name: string } | null;
  object: { name: string | null; catalogId: string | null };
  site: {
    name: string | null;
    source: SiteSource;
    latitudeDeg: number;
    longitudeDeg: number;
    elevationM: number;
    timeZone: string;
  };
  measures: {
    /** Measurement engine: native Rust module or TypeScript version (same results). */
    engine: "rust" | "typescript";
    method: string;
    frames: StoredMeasure[];
  };
  diagnostic: Serialized<Omit<NightDiagnostic, "frames">> & { frames: StoredFrameQuality[] };
}

export async function readNightFile(nightDir: string): Promise<NightFile | null> {
  try {
    const data = JSON.parse(await readFile(await ownFileToRead(nightDir, NIGHT_FILE), "utf8")) as NightFile;
    const knownSchema = data.schema === NIGHT_FILE_SCHEMA || LEGACY_SCHEMAS.includes(data.schema);
    if (!knownSchema || data.version !== NIGHT_FILE_VERSION) return null;
    return data;
  } catch (e) {
    if ((e as NodeJS.ErrnoException).code === "ENOENT" || e instanceof SyntaxError) return null;
    throw e;
  }
}

/** Writes through a temporary file, so that a half-written JSON is never left behind. */
export async function writeNightFile(nightDir: string, data: NightFile): Promise<string> {
  const path = await ownFileToWrite(nightDir, NIGHT_FILE);
  const tmp = `${path}.tmp`;
  await writeFile(tmp, JSON.stringify(data, null, 1) + "\n", "utf8");
  await rename(tmp, path);
  // a copy written at the root of the folder by an early version is now outdated
  await rm(join(nightDir, NIGHT_FILE), { force: true });
  return path;
}

const round = (v: number, digits: number) => Math.round(v * 10 ** digits) / 10 ** digits;

/** Replaces every Date with its ISO string. */
function serialize<T>(value: T): Serialized<T> {
  return JSON.parse(JSON.stringify(value)) as Serialized<T>;
}

/** "diagnostic" part of the file, from the computed diagnostic. */
export function storedDiagnostic(d: NightDiagnostic, relative: (file: string) => string): NightFile["diagnostic"] {
  const { frames, ...rest } = d;
  return {
    ...serialize(rest),
    frames: frames.map((f) => ({
      file: relative(f.file),
      timeUtc: f.timeUtc.toISOString(),
      index: f.index,
      smoothed: f.smoothed,
      transparency: f.transparency,
      weight: round(f.weight, 3),
      skyExcessAdu: round(f.skyExcessAdu, 1),
      moonAltDeg: round(f.moonAltDeg, 1),
      sunAltDeg: round(f.sunAltDeg, 1),
      verdict: f.verdict,
      fwhmArcsec: f.fwhmArcsec,
      elongation: f.elongation,
      alignment: f.alignment,
    })),
  };
}
