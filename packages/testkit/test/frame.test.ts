// SPDX-FileCopyrightText: 2026 Aurélien Revault d'Allonnes and contributors
// SPDX-License-Identifier: AGPL-3.0-or-later

import { mkdtemp, readFile, rm } from "node:fs/promises";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { FrameMeasure, MeasureOptions } from "@astro-night-studio/imaging";
import { detectInstrument } from "@astro-night-studio/instruments";
import { measureFramesFallback, parseFitsDate, parseFitsHeader, readFitsHeader } from "@astro-night-studio/importer";
import { fitsFrame, randomStars, writeFrame, type SyntheticFrame, type SyntheticStar } from "../src/index";

type Measurer = (paths: string[], options: MeasureOptions) => Promise<FrameMeasure[]>;

/** The native measurer, or the reason it cannot be loaded on this machine. */
function loadNative(): { measure: Measurer | null; reason: string } {
  try {
    const require = createRequire(import.meta.url);
    const mod = require("@astro-night-studio/imaging") as { measureFrames: Measurer };
    return { measure: mod.measureFrames, reason: "" };
  } catch (e) {
    return { measure: null, reason: e instanceof Error ? e.message : String(e) };
  }
}
const native = loadNative();
if (!native.measure) console.warn(`UC15.1.1 native round trip skipped: the imaging module cannot load (${native.reason})`);

const BLOCK = 2880;

/** Keywords of the header cards, in order, up to END. */
function cardKeys(bytes: Buffer): string[] {
  const keys: string[] = [];
  for (let pos = 0; pos + 80 <= bytes.length; pos += 80) {
    const key = bytes.toString("ascii", pos, pos + 8).trim();
    if (key === "END") break;
    keys.push(key);
  }
  return keys;
}

let root = "";
beforeAll(async () => {
  root = await mkdtemp(join(tmpdir(), "astro-testkit-frame-"));
});
afterAll(async () => {
  if (root) await rm(root, { recursive: true, force: true });
});

/** Frame with known parameters: ~30 round stars, one of them clearly the brightest. */
function measurableFrame(): { params: SyntheticFrame; brightest: SyntheticStar } {
  const width = 384;
  const height = 216;
  const fwhmPx = 5;
  const brightest: SyntheticStar = { x: 192.3, y: 108.6, flux: 120_000, fwhmPx };
  const others = randomStars(40, { width, height, seed: 3, fluxMin: 15_000, fluxMax: 60_000, fwhmPx, margin: 20 })
    .filter((s) => Math.hypot(s.x - brightest.x, s.y - brightest.y) > 16)
    .slice(0, 29);
  return {
    params: { width, height, skyAdu: 224, noiseAdu: 10, stars: [brightest, ...others], seed: 5 },
    brightest,
  };
}

function checkMeasure(m: FrameMeasure, params: SyntheticFrame, brightest: SyntheticStar): void {
  const written = params.stars!.length;
  const fwhm = params.stars![0]!.fwhmPx;
  expect(m.error).toBeUndefined();
  expect(m.width).toBe(params.width);
  expect(m.height).toBe(params.height);
  // sky: raw ADU of the green pixels
  expect(Math.abs(m.skyAdu - params.skyAdu!) / params.skyAdu!).toBeLessThanOrEqual(0.03);
  // noise: the measurement reports 0.6745 × the clipped standard deviation
  const expectedNoise = 0.6745 * params.noiseAdu!;
  expect(Math.abs(m.noiseMad - expectedNoise) / expectedNoise).toBeLessThanOrEqual(0.15);
  // stars
  expect(m.stars).toBeGreaterThanOrEqual(Math.floor(0.8 * written));
  expect(m.stars).toBeLessThanOrEqual(Math.ceil(1.1 * written));
  // shape: FWHM in full-resolution pixels, round stars
  expect(m.shapeStars).toBeGreaterThan(0);
  expect(Math.abs(m.fwhmPx - fwhm) / fwhm).toBeLessThanOrEqual(0.25);
  expect(m.elongation).toBeLessThan(0.1);
  // the brightest star comes first in the positions
  expect(m.starPositions.length).toBeGreaterThanOrEqual(2);
  const [x, y] = m.starPositions;
  expect(Math.hypot(x! - brightest.x, y! - brightest.y)).toBeLessThanOrEqual(2);
}

describe("F15.1 Synthetic fixtures", () => {
  it("UC15.1.1 writes a valid FITS frame with a Vespera-like header", async () => {
    const timeUtc = new Date("2026-08-10T00:12:34Z");
    const params: SyntheticFrame = { width: 256, height: 144, timeUtc, exposureS: 20, tempC: 21.5, object: "M31", offsetAdu: 240 };
    const bytes = fitsFrame(params);

    expect(bytes.length % BLOCK).toBe(0);
    expect(bytes.length).toBeGreaterThanOrEqual(BLOCK + 256 * 144 * 2);
    expect(bytes.toString("ascii", 0, 9)).toBe("SIMPLE  =");

    const h = parseFitsHeader(bytes)!;
    expect(h).not.toBeNull();
    expect(h["SIMPLE"]).toBe(true);
    expect(h["BITPIX"]).toBe(16);
    expect(h["NAXIS"]).toBe(2);
    expect(h["NAXIS1"]).toBe(256);
    expect(h["NAXIS2"]).toBe(144);
    expect(h["BZERO"]).toBe(32768);
    expect(parseFitsDate(h["DATE-OBS"])!.toISOString()).toBe(timeUtc.toISOString());
    expect(h["EXPOSURE"]).toBe(20);
    expect(h["TEMP"]).toBe(21.5);
    expect(h["OBJECT"]).toBe("M31");
    expect(h["BAYERPAT"]).toBe("GBRG");
    expect(h["OFFSET"]).toBe(240);
    expect(h["INSTRUME"]).toBe("vespera2-synthetic");
    expect(detectInstrument(h)?.id).toBe("vaonis-vespera-2");

    // written to disk, the same header is read back without the pixels
    const path = join(root, "header.fits");
    await writeFrame(path, params);
    expect(await readFile(path)).toEqual(bytes);
    expect((await readFitsHeader(path))["NAXIS1"]).toBe(256);
  });

  it("UC15.1.1 uses the documented defaults when no parameter is given", () => {
    const h = parseFitsHeader(fitsFrame())!;
    expect(h["NAXIS1"]).toBe(256);
    expect(h["NAXIS2"]).toBe(144);
    expect(h["BAYERPAT"]).toBe("GBRG");
    expect(h["OFFSET"]).toBe(240);
    expect(h["EXPOSURE"]).toBe(10);
    expect(h["TEMP"]).toBe(18);
    expect(h["OBJECT"]).toBe("M31");
    expect(parseFitsDate(h["DATE-OBS"])!.toISOString()).toBe("2026-08-09T22:00:00.000Z");
  });

  it("UC15.1.1 applies extra and overriding header cards", () => {
    const h = parseFitsHeader(fitsFrame({ header: { GAIN: 200, FILTER: "DUO", SIMULATD: true, OBJECT: "NGC7000" } }))!;
    expect(h["GAIN"]).toBe(200);
    expect(h["FILTER"]).toBe("DUO");
    expect(h["SIMULATD"]).toBe(true);
    expect(h["OBJECT"]).toBe("NGC7000");
    // a key given once appears once
    expect(cardKeys(fitsFrame({ header: { OBJECT: "NGC7000" } })).filter((k) => k === "OBJECT")).toHaveLength(1);

    const other = parseFitsHeader(fitsFrame({ header: { INSTRUME: "other-scope" } }))!;
    expect(other["INSTRUME"]).toBe("other-scope");
    expect(detectInstrument(other)).toBeNull();
  });

  it("UC15.1.1 is deterministic for a seed", () => {
    const stars = randomStars(10, { width: 256, height: 144, seed: 4 });
    expect(randomStars(10, { width: 256, height: 144, seed: 4 })).toEqual(stars);
    expect(stars).toHaveLength(10);
    expect(fitsFrame({ seed: 7, stars }).equals(fitsFrame({ seed: 7, stars }))).toBe(true);
    expect(fitsFrame({ seed: 7, stars }).equals(fitsFrame({ seed: 8, stars }))).toBe(false);
  });

  it("UC15.1.1 places random stars inside the margins with the requested flux and FWHM", () => {
    const stars = randomStars(50, { width: 384, height: 216, seed: 9, fluxMin: 1000, fluxMax: 2000, fwhmPx: 4.5, margin: 20 });
    expect(stars).toHaveLength(50);
    for (const s of stars) {
      expect(s.x).toBeGreaterThanOrEqual(20);
      expect(s.x).toBeLessThanOrEqual(384 - 20);
      expect(s.y).toBeGreaterThanOrEqual(20);
      expect(s.y).toBeLessThanOrEqual(216 - 20);
      expect(s.flux).toBeGreaterThanOrEqual(1000);
      expect(s.flux).toBeLessThanOrEqual(2000);
      expect(s.fwhmPx).toBe(4.5);
    }
  });

  it("UC15.1.1 measuring a synthetic frame gives back its parameters (fallback)", async () => {
    const { params, brightest } = measurableFrame();
    expect(params.stars!.length).toBe(30);
    const path = join(root, "measure-fallback.fits");
    await writeFrame(path, params);
    const [m] = await measureFramesFallback([path], { bayer: "GBRG" });
    checkMeasure(m!, params, brightest);
  });

  it.skipIf(!native.measure)("UC15.1.1 measuring a synthetic frame gives back its parameters (native imaging module)", async () => {
    const { params, brightest } = measurableFrame();
    const path = join(root, "measure-native.fits");
    await writeFrame(path, params);
    const [m] = await native.measure!([path], { bayer: "GBRG" });
    checkMeasure(m!, params, brightest);
  });
});
