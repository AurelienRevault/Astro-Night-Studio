// SPDX-FileCopyrightText: 2026 Aurélien Revault d'Allonnes and contributors
// SPDX-License-Identifier: AGPL-3.0-or-later

import { relative, sep } from "node:path";
import { diagnoseNight, type FrameRecord, type NightDiagnostic, type Observer } from "@astro-night-studio/core";
import { objectById } from "@astro-night-studio/catalog";
import { getMeasurer } from "./measure";
import { nightDateOf } from "./plan";
import { loadSettings, resolveSite, type ResolvedSite, type Settings } from "./settings";
import { identifyNight, inventoryNight, readNightHeaders, sampleFrames, type NightFrameInfo, type NightIdentity, type NightInventory } from "./night";
import { NIGHT_FILE_SCHEMA, NIGHT_FILE_VERSION, readNightFile, storedDiagnostic, writeNightFile, type NightFile, type StoredMeasure } from "./store";

export interface AnalyzeOptions {
  /** Forced site (takes priority over the header and the settings). */
  observer?: Observer;
  /** User settings already loaded; otherwise read from the user's configuration folder. */
  settings?: Settings;
  /** Number of frames measured per session; absent = every frame. */
  samplePerSession?: number;
  /** Ignores stored measurements and reads every frame again. */
  remeasure?: boolean;
  /** Writes diagnostic.json in the night folder (default: yes). */
  save?: boolean;
  /** Called while measuring: (frames measured, total to measure). */
  onProgress?: (done: number, total: number) => void;
}

export type NightAnalysis =
  | {
      kind: "raw-frames";
      inventory: NightInventory;
      identity: NightIdentity;
      site: ResolvedSite;
      diagnostic: NightDiagnostic;
      errors: string[];
      nativeMeasure: boolean;
      /** Frames measured during this analysis, and frames reused from the stored file. */
      measuredNow: number;
      reused: number;
      /** Path of the diagnostic.json written, or null. */
      savedTo: string | null;
    }
  /** No FITS frames: only the stacked image produced by the instrument (processing starts at cropping). */
  | { kind: "vendor-stack-only"; inventory: NightInventory; file: string }
  | { kind: "empty"; inventory: NightInventory };

/**
 * Description of the measurement method. Stored measurements made with another method are
 * measured again, so a change of method never mixes old and new values.
 */
/**
 * Version of the diagnostic (verdicts, summary, score). Raise it whenever their computation
 * changes: nights analyzed with an older version are analyzed again, from their stored
 * measurements (fast, no frame is read again).
 */
export const DIAGNOSTIC_VERSION = 2;

const MEASURE_METHOD =
  "green channel; sky = mean of the two middle corner medians; noise = 3-sigma clipped std × 0.6745; " +
  "stars = local maxima > 10 sigma with ≥ 4 lit neighbours; shape = elliptical Gaussian fit (LM, 9×9) of unsaturated stars > 20 sigma; " +
  "positions = 40 brightest by 5×5 flux";

/**
 * Analyzes a night: headers of every frame, measurements (reusing the stored ones when the
 * files have not changed), diagnostic, and writing of diagnostic.json.
 */
export async function analyzeNight(dir: string, opts: AnalyzeOptions = {}): Promise<NightAnalysis> {
  return analyzeInventory(await inventoryNight(dir), opts);
}

/**
 * Analyzes the frames of an inventory: a night folder of the library, or frames referenced
 * where they are (see inventoryFromFiles). The night's files are read from and written to
 * `inventory.dir`.
 */
export async function analyzeInventory(inventory: NightInventory, opts: AnalyzeOptions = {}): Promise<NightAnalysis> {
  const dir = inventory.dir;
  const frameCount = inventory.sessions.reduce((n, s) => n + s.files.length, 0);
  if (frameCount === 0) {
    if (inventory.vendorStack) {
      return {
        kind: "vendor-stack-only",
        inventory,
        file: inventory.vendorStack,
      };
    }
    return { kind: "empty", inventory };
  }

  const all = await readNightHeaders(inventory);
  const identity = identifyNight(all);
  if (!identity.instrument) {
    throw new Error("Unknown instrument: this smart telescope model has no profile in the app yet.");
  }
  const profile = identity.instrument;
  // paths stored relative to the night folder, or absolute for referenced frames
  const base = inventory.baseDir;
  const rel = (file: string) => (base ? relative(base, file).split(sep).join("/") : file);

  // Stored measurements that are still valid (same file size and date).
  const previous = opts.remeasure ? null : await readNightFile(dir);
  const cached = new Map<string, StoredMeasure>();
  if (previous?.measures.method === MEASURE_METHOD) for (const m of previous.measures.frames) cached.set(m.file, m);
  const isValid = (f: NightFrameInfo) => {
    const c = cached.get(rel(f.file));
    return c !== undefined && c.sizeBytes === f.sizeBytes && c.mtimeMs === f.mtimeMs;
  };

  const wanted = opts.samplePerSession ? sampleFrames(all, opts.samplePerSession) : all;
  const toMeasure = wanted.filter((f) => !isValid(f));

  const { measure: measureFrames, native } = getMeasurer();
  const fresh = new Map<string, StoredMeasure>();
  const errors: string[] = [];
  const chunk = 48;
  for (let i = 0; i < toMeasure.length; i += chunk) {
    const part = toMeasure.slice(i, i + chunk);
    const measures = await measureFrames(
      part.map((f) => f.file),
      { bayer: profile.sensor.bayer },
    );
    measures.forEach((m, j) => {
      const f = part[j]!;
      if (m.error) {
        errors.push(`${f.file} : ${m.error}`);
        return;
      }
      fresh.set(rel(f.file), {
        file: rel(f.file),
        session: f.session,
        timeUtc: f.timeUtc.toISOString(),
        exposureS: f.exposureS,
        tempC: f.tempC,
        sizeBytes: f.sizeBytes,
        mtimeMs: f.mtimeMs,
        skyAdu: Math.round(m.skyAdu * 10) / 10,
        noise: Math.round(m.noiseMad * 1000) / 1000,
        stars: m.stars,
        fwhmPx: Number.isFinite(m.fwhmPx) ? Math.round(m.fwhmPx * 100) / 100 : null,
        elongation: Number.isFinite(m.elongation) ? Math.round(m.elongation * 1000) / 1000 : null,
        starXY: pairs(m.starPositions),
      });
    });
    opts.onProgress?.(Math.min(i + chunk, toMeasure.length), toMeasure.length);
  }

  // Every measurement available for this night, in chronological order.
  const stored: StoredMeasure[] = all
    .map((f) => fresh.get(rel(f.file)) ?? (isValid(f) ? cached.get(rel(f.file)) : undefined))
    .filter((m): m is StoredMeasure => m !== undefined);
  const byRel = new Map(all.map((f) => [rel(f.file), f]));
  const records: FrameRecord[] = stored.map((m) => ({
    file: byRel.get(m.file)!.file,
    session: m.session,
    timeUtc: new Date(m.timeUtc),
    exposureS: m.exposureS,
    tempC: m.tempC,
    skyAdu: m.skyAdu,
    noise: m.noise,
    stars: m.stars,
    fwhmPx: m.fwhmPx ?? NaN,
    elongation: m.elongation ?? NaN,
    starPositions: m.starXY,
  }));

  const site: ResolvedSite = opts.observer
    ? { observer: opts.observer, source: "command-line", name: null }
    : await resolveSite(dir, all[0]?.header, opts.settings ?? (await loadSettings(dir)));
  // the night's date is the evening it started, read from the frames (a folder may be misnamed)
  if (all[0]) inventory.date = nightDateOf(all[0].timeUtc, site.observer.timeZone);
  if (!inventory.objectFolder) inventory.objectFolder = identity.objectName ?? "";
  const object = identity.objectId ? objectById(identity.objectId) : null;
  const diagnostic = diagnoseNight(records, profile.quality, site.observer, {
    allFrames: all,
    pixelScaleArcsec: (206.265 * profile.sensor.pixelSizeUm) / profile.optics.focalMm,
    frameSize: { width: profile.sensor.widthPx, height: profile.sensor.heightPx },
    target: object ? { raDeg: object.raDeg, decDeg: object.decDeg } : null,
  });

  let savedTo: string | null = null;
  if (opts.save !== false) {
    const file: NightFile = {
      schema: NIGHT_FILE_SCHEMA,
      version: NIGHT_FILE_VERSION,
      generatedAt: new Date().toISOString(),
      diagnosticVersion: DIAGNOSTIC_VERSION,
      night: { date: inventory.date, objectFolder: inventory.objectFolder },
      instrument: { id: profile.id, name: profile.name },
      object: { name: identity.objectName, catalogId: identity.objectId },
      site: { name: site.name, source: site.source, ...site.observer },
      measures: { engine: native ? "rust" : "typescript", method: MEASURE_METHOD, frames: stored },
      diagnostic: storedDiagnostic(diagnostic, rel),
    };
    savedTo = await writeNightFile(dir, file);
  }

  return {
    kind: "raw-frames",
    inventory,
    identity,
    site,
    diagnostic,
    errors,
    nativeMeasure: native,
    measuredNow: fresh.size,
    reused: stored.length - fresh.size,
    savedTo,
  };
}

/** [x0, y0, x1, y1, …] → [[x0, y0], [x1, y1], …], rounded to 0.1 px. */
function pairs(flat: number[]): [number, number][] {
  const out: [number, number][] = [];
  for (let i = 0; i + 1 < flat.length; i += 2) out.push([Math.round(flat[i]! * 10) / 10, Math.round(flat[i + 1]! * 10) / 10]);
  return out;
}
