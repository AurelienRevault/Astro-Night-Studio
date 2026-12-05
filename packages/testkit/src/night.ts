// SPDX-FileCopyrightText: 2026 Aurélien Revault d'Allonnes and contributors
// SPDX-License-Identifier: AGPL-3.0-or-later

import { mkdir, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { FALLBACK_OBSERVER, moonAltitudeDeg, moonRiseSet, type Observer } from "@astro-night-studio/core";
import { fitsFrame, randomStars, type SyntheticStar } from "./frame";
import { tiffImage } from "./tiff";

export type ScenarioId = "dark-night" | "moonrise" | "clouds" | "three-sessions" | "tiff-only" | "macos-files";

export interface SyntheticNight {
  /** Night folder: <root>/M31/<date>. */
  dir: string;
  /** Night date (evening), YYYY-MM-DD. */
  date: string;
  /** Absolute paths of the FITS frames written, in time order. */
  frames: string[];
  /** Site of the scenario, also written in the frames (SITELAT, SITELONG, SITEELEV). */
  observer: Observer;
  /** What the scenario holds, for the tests to compare with the diagnostic. */
  expected: {
    sessions: string[];
    clouds?: { startUtc: Date; endUtc: Date };
    moonriseUtc?: Date;
  };
}

const OBJECT = "M31";
const WIDTH = 256;
const HEIGHT = 144;
const STARS = 25;
const NOISE_ADU = 10;
const DARK_SKY_ADU = 224;
/** One 10 s frame every 3 minutes: tens of frames for a whole night, fine enough for events. */
const CADENCE_MIN = 3;
const EXPOSURE_S = 10;
/** Star flux left by the clouds: no star stays above the detection threshold. */
const CLOUD_TRANSMISSION = 0.03;
/** Sky brightening per degree of Moon altitude, in ADU (about 40 % illuminated). */
const MOON_ADU_PER_DEG = 3;

const MIN = 60_000;
const utc = (iso: string) => new Date(`${iso}Z`);

interface Session {
  name: string;
  from: Date;
  to: Date;
}

/** Times of a session: one frame every CADENCE_MIN from `from`, up to `to` excluded. */
function times(s: Session): Date[] {
  const out: Date[] = [];
  for (let t = s.from.getTime(); t < s.to.getTime(); t += CADENCE_MIN * MIN) out.push(new Date(t));
  return out;
}

interface FrameConditions {
  skyAdu: number;
  noiseAdu: number;
  starScale: number;
}

interface ScenarioPlan {
  date: string;
  sessions: Session[];
  conditions: (t: Date) => FrameConditions;
  expected: SyntheticNight["expected"];
  macosFiles: boolean;
}

const dark = (): FrameConditions => ({ skyAdu: DARK_SKY_ADU, noiseAdu: NOISE_ADU, starScale: 1 });

/** Noise grows with the square root of the sky signal, as photon noise does. */
function skyNoise(excessAdu: number): number {
  return NOISE_ADU * Math.sqrt(1 + excessAdu / 100);
}

// 2026-08-12: new Moon; it rises only near dawn, after the frames.
const MOONLESS_DATE = "2026-08-12";
const moonlessNight: Session = { name: "lights", from: utc("2026-08-12T21:30:00"), to: utc("2026-08-13T01:30:00") };

function plan(scenario: ScenarioId, observer: Observer): ScenarioPlan {
  switch (scenario) {
    case "dark-night":
    case "macos-files":
      return {
        date: MOONLESS_DATE,
        sessions: [moonlessNight],
        conditions: dark,
        expected: { sessions: ["lights"] },
        macosFiles: scenario === "macos-files",
      };
    case "clouds": {
      const clouds = { startUtc: utc("2026-08-12T23:40:00"), endUtc: utc("2026-08-13T00:35:00") };
      return {
        date: MOONLESS_DATE,
        sessions: [moonlessNight],
        conditions: (t) => (t >= clouds.startUtc && t < clouds.endUtc ? { ...dark(), starScale: CLOUD_TRANSMISSION } : dark()),
        expected: { sessions: ["lights"], clouds },
        macosFiles: false,
      };
    }
    case "moonrise": {
      // 2026-08-06: the Moon (about 40 % lit) rises at about 22:23 UTC in the centre of France.
      const session: Session = { name: "lights", from: utc("2026-08-06T21:30:00"), to: utc("2026-08-07T00:30:00") };
      const moonriseUtc = moonRiseSet("rise", session.from, session.to, observer);
      if (!moonriseUtc) throw new Error("moonrise scenario: no moonrise during the frames");
      return {
        date: "2026-08-06",
        sessions: [session],
        conditions: (t) => {
          const excess = MOON_ADU_PER_DEG * Math.max(0, moonAltitudeDeg(t, observer));
          return { skyAdu: DARK_SKY_ADU + excess, noiseAdu: skyNoise(excess), starScale: 1 };
        },
        expected: { sessions: ["lights"], moonriseUtc },
        macosFiles: false,
      };
    }
    case "three-sessions":
      // gaps of 45 min, longer than the 30 min a 3 min cadence needs to count as a gap
      return {
        date: MOONLESS_DATE,
        sessions: [
          { name: "lights", from: utc("2026-08-12T21:30:00"), to: utc("2026-08-12T22:30:00") },
          { name: "lights_2", from: utc("2026-08-12T23:15:00"), to: utc("2026-08-13T00:15:00") },
          { name: "lights_3", from: utc("2026-08-13T01:00:00"), to: utc("2026-08-13T01:45:00") },
        ],
        conditions: dark,
        expected: { sessions: ["lights", "lights_2", "lights_3"] },
        macosFiles: false,
      };
    case "tiff-only":
      return { date: MOONLESS_DATE, sessions: [], conditions: dark, expected: { sessions: [] }, macosFiles: false };
  }
}

/** AppleDouble file as macOS leaves next to each file on a non-Apple disk ("._name"). */
function appleDouble(): Buffer {
  const b = Buffer.alloc(512);
  b.writeUInt32BE(0x00051607, 0); // AppleDouble magic
  b.writeUInt32BE(0x00020000, 4); // version 2
  b.write("Mac OS X        ", 8, "ascii");
  return b;
}

/**
 * Writes a small synthetic night for a scenario under `root` (<root>/M31/<date>), with
 * frames of 256 × 144 pixels: dark night, rising Moon, clouds from 23:40 to 0:35 UTC, three
 * sessions, the instrument's TIFF only, or macOS "._" files next to the frames.
 */
export async function writeNight(root: string, scenario: ScenarioId, opts: { seed?: number } = {}): Promise<SyntheticNight> {
  const seed = opts.seed ?? 1;
  const observer: Observer = { ...FALLBACK_OBSERVER };
  const p = plan(scenario, observer);
  const dir = join(root, OBJECT, p.date);
  await mkdir(dir, { recursive: true });

  if (scenario === "tiff-only") {
    await writeFile(join(dir, "00_stack_vespera.tiff"), tiffImage(64, 36));
    return { dir, date: p.date, frames: [], observer, expected: p.expected };
  }

  const field: SyntheticStar[] = randomStars(STARS, { width: WIDTH, height: HEIGHT, seed, fluxMin: 8_000, fluxMax: 40_000, fwhmPx: 4, margin: 14 });
  const site = { SITELAT: observer.latitudeDeg, SITELONG: observer.longitudeDeg, SITEELEV: observer.elevationM };
  const frames: string[] = [];
  let index = 0;
  for (const s of p.sessions) {
    const sdir = join(dir, s.name);
    await mkdir(sdir, { recursive: true });
    for (const [i, t] of times(s).entries()) {
      const c = p.conditions(t);
      const name = `img-${String(i + 1).padStart(4, "0")}.fits`;
      const path = join(sdir, name);
      const stars = c.starScale === 1 ? field : field.map((st) => ({ ...st, flux: st.flux * c.starScale }));
      await writeFile(
        path,
        fitsFrame({ width: WIDTH, height: HEIGHT, skyAdu: c.skyAdu, noiseAdu: c.noiseAdu, stars, timeUtc: t, exposureS: EXPOSURE_S, object: OBJECT, header: site, seed: seed * 100_003 + ++index }),
      );
      if (p.macosFiles) await writeFile(join(sdir, `._${name}`), appleDouble());
      frames.push(path);
    }
  }
  return { dir, date: p.date, frames, observer, expected: p.expected };
}
