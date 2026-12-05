// SPDX-FileCopyrightText: 2026 Aurélien Revault d'Allonnes and contributors
// SPDX-License-Identifier: AGPL-3.0-or-later

import { mkdtemp, readdir, readFile, rm, stat } from "node:fs/promises";
import { tmpdir } from "node:os";
import { basename, dirname, join, relative, resolve, isAbsolute } from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { NightEvent, Observer } from "@astro-night-studio/core";
import { analyzeNight, readFitsHeader, siteFromHeader, type NightAnalysis, type Settings } from "@astro-night-studio/importer";
import { writeNight, type ScenarioId, type SyntheticNight } from "../src/index";

/** Settings given to the analysis, so the user's real configuration is never read. */
const SETTINGS: Settings = { version: 1, language: null, libraryPath: null, sites: [], defaultSiteId: null };
const MINUTE = 60_000;
const SLOW = 30_000;

let base = "";
let previousConfigDir: string | undefined;
beforeAll(async () => {
  base = await mkdtemp(join(tmpdir(), "astro-testkit-night-"));
  // belt and braces: if anything reads the settings, it reads an empty temp folder
  previousConfigDir = process.env["ASTRO_CONFIG_DIR"];
  process.env["ASTRO_CONFIG_DIR"] = join(base, "config");
});
afterAll(async () => {
  if (previousConfigDir === undefined) delete process.env["ASTRO_CONFIG_DIR"];
  else process.env["ASTRO_CONFIG_DIR"] = previousConfigDir;
  if (base) await rm(base, { recursive: true, force: true });
});

/** Writes a scenario in its own library root, inside the test's temp folder. */
async function night(scenario: ScenarioId): Promise<{ root: string; night: SyntheticNight }> {
  const root = await mkdtemp(join(base, `${scenario}-`));
  return { root, night: await writeNight(root, scenario, { seed: 1 }) };
}

function observerOf(n: SyntheticNight): Observer {
  return n.observer;
}

async function analyze(n: SyntheticNight): Promise<Extract<NightAnalysis, { kind: "raw-frames" }>> {
  const a = await analyzeNight(n.dir, { observer: observerOf(n), settings: SETTINGS, save: false });
  expect(a.kind).toBe("raw-frames");
  if (a.kind !== "raw-frames") throw new Error(`unexpected analysis kind ${a.kind}`);
  expect(a.errors).toEqual([]);
  return a;
}

const ofKind = (events: NightEvent[], kind: NightEvent["kind"]) => events.filter((e) => e.kind === kind);
const minutesBetween = (a: Date, b: Date) => Math.abs(a.getTime() - b.getTime()) / MINUTE;
const inside = (root: string, p: string) => {
  const r = relative(root, p);
  return r !== "" && !r.startsWith("..") && !isAbsolute(r);
};
function median(v: number[]): number {
  const s = [...v].sort((a, b) => a - b);
  const n = s.length;
  return n % 2 ? s[(n - 1) / 2]! : (s[n / 2 - 1]! + s[n / 2]!) / 2;
}

describe("F15.1 Synthetic fixtures", () => {
  it("UC15.1.2 writes a small night in a temporary folder", async () => {
    const { root, night: n } = await night("dark-night");
    expect(n.date).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    expect(resolve(n.dir)).toBe(resolve(join(root, "M31", n.date)));
    expect(n.expected.sessions).toEqual(["lights"]);
    expect(n.frames.length).toBeGreaterThanOrEqual(20);
    expect(n.frames.length).toBeLessThanOrEqual(150);
    for (const f of n.frames) {
      expect(isAbsolute(f)).toBe(true);
      expect(inside(root, f)).toBe(true);
      expect(resolve(dirname(f))).toBe(resolve(join(n.dir, "lights")));
      expect(basename(f)).toMatch(/\.fits?$/i);
      expect((await stat(f)).isFile()).toBe(true);
    }
    // every FITS file of the session folder is listed
    const onDisk = (await readdir(join(n.dir, "lights"))).filter((f) => /\.fits?$/i.test(f));
    expect(onDisk.sort()).toEqual(n.frames.map((f) => basename(f)).sort());
    // the site of the scenario is in the header
    const site = siteFromHeader(await readFitsHeader(n.frames[0]!));
    expect(site).not.toBeNull();
    expect(site!.latitudeDeg).toBeCloseTo(n.observer.latitudeDeg, 3);
    expect(site!.longitudeDeg).toBeCloseTo(n.observer.longitudeDeg, 3);
  }, SLOW);

  it("UC15.1.2 the same seed writes the same night", async () => {
    const a = await night("dark-night");
    const b = await night("dark-night");
    expect(a.night.frames.map((f) => basename(f))).toEqual(b.night.frames.map((f) => basename(f)));
    expect((await readFile(a.night.frames[3]!)).equals(await readFile(b.night.frames[3]!))).toBe(true);
  }, SLOW);

  it("UC15.1.2 dark night has no clouds and no moonrise", async () => {
    const { night: n } = await night("dark-night");
    expect(n.expected.clouds).toBeUndefined();
    expect(n.expected.moonriseUtc).toBeUndefined();
    const a = await analyze(n);
    expect(a.diagnostic.frames.length).toBe(n.frames.length);
    expect(ofKind(a.diagnostic.events, "clouds")).toEqual([]);
    expect(ofKind(a.diagnostic.events, "moonrise")).toEqual([]);
    expect(ofKind(a.diagnostic.events, "gap")).toEqual([]);
  }, SLOW);

  it("UC15.1.2 the diagnostic finds the clouds of the clouds scenario", async () => {
    const { night: n } = await night("clouds");
    const expected = n.expected.clouds!;
    expect(expected).toBeDefined();
    expect([expected.startUtc.getUTCHours(), expected.startUtc.getUTCMinutes()]).toEqual([23, 40]);
    expect([expected.endUtc.getUTCHours(), expected.endUtc.getUTCMinutes()]).toEqual([0, 35]);
    expect(expected.endUtc.getTime() - expected.startUtc.getTime()).toBe(55 * MINUTE);

    const a = await analyze(n);
    const clouds = ofKind(a.diagnostic.events, "clouds");
    expect(clouds).toHaveLength(1);
    expect(minutesBetween(clouds[0]!.startUtc, expected.startUtc)).toBeLessThanOrEqual(10);
    expect(minutesBetween(clouds[0]!.endUtc!, expected.endUtc)).toBeLessThanOrEqual(10);
  }, SLOW);

  it("UC15.1.2 the diagnostic finds the moonrise", async () => {
    const { night: n } = await night("moonrise");
    const expected = n.expected.moonriseUtc!;
    expect(expected).toBeDefined();

    const a = await analyze(n);
    const frames = a.diagnostic.frames;
    const first = frames[0]!.timeUtc;
    const last = frames[frames.length - 1]!.timeUtc;
    // the event comes from the ephemeris, like expected.moonriseUtc: this only checks that the
    // scenario's dates and site put the moonrise inside the frames; the sky checks below test the frames
    const rises = ofKind(a.diagnostic.events, "moonrise");
    expect(rises).toHaveLength(1);
    const rise = rises[0]!.startUtc;
    expect(minutesBetween(rise, expected)).toBeLessThanOrEqual(15);
    expect(rise.getTime()).toBeGreaterThan(first.getTime());
    expect(rise.getTime()).toBeLessThan(last.getTime());

    // the measured sky is brighter after the moonrise
    const before = frames.filter((f) => f.timeUtc < rise).map((f) => f.skyExcessAdu);
    const after = frames.filter((f) => f.timeUtc > rise).map((f) => f.skyExcessAdu);
    expect(before.length).toBeGreaterThanOrEqual(3);
    expect(after.length).toBeGreaterThanOrEqual(3);
    // by the end, the Moon brightens the sky more than the diagnostic's "sky-brightening" margin (30 ADU)
    const end = frames.slice(-5).map((f) => f.skyExcessAdu);
    expect(median(end) - median(before)).toBeGreaterThan(30);
    expect(median(after)).toBeGreaterThan(median(before));
  }, SLOW);

  it("UC15.1.2 three sessions", async () => {
    const { night: n } = await night("three-sessions");
    expect(n.expected.sessions).toEqual(["lights", "lights_2", "lights_3"]);
    for (const s of n.expected.sessions) expect((await stat(join(n.dir, s))).isDirectory()).toBe(true);

    const a = await analyze(n);
    expect(a.inventory.sessions.map((s) => s.name)).toEqual(["lights", "lights_2", "lights_3"]);
    expect(a.diagnostic.sessions.map((s) => s.name)).toEqual(["lights", "lights_2", "lights_3"]);
    expect(a.inventory.sessions.reduce((k, s) => k + s.files.length, 0)).toBe(n.frames.length);
    expect(ofKind(a.diagnostic.events, "gap").length).toBeGreaterThanOrEqual(2);
  }, SLOW);

  it("UC15.1.2 tiff only", async () => {
    const { root, night: n } = await night("tiff-only");
    expect(n.frames).toEqual([]);
    const tiff = join(n.dir, "00_stack_vespera.tiff");
    expect(inside(root, tiff)).toBe(true);
    const head = (await readFile(tiff)).subarray(0, 4);
    const magic = head.toString("latin1");
    expect(magic === "II*\0" || magic === "MM\0*").toBe(true);

    const a = await analyzeNight(n.dir, { observer: observerOf(n), settings: SETTINGS, save: false });
    expect(a.kind).toBe("vendor-stack-only");
    if (a.kind === "vendor-stack-only") expect(resolve(n.dir, a.file)).toBe(resolve(tiff));
  }, SLOW);

  it("UC15.1.2 macOS files", async () => {
    const { night: n } = await night("macos-files");
    expect(n.frames.length).toBeGreaterThan(0);
    const appleDouble: string[] = [];
    for (const s of n.expected.sessions) {
      const dir = join(n.dir, s);
      for (const f of await readdir(dir)) if (f.startsWith("._")) appleDouble.push(join(dir, f));
    }
    expect(appleDouble.length).toBeGreaterThan(0);
    const frames = new Set(n.frames.map((f) => resolve(f)));
    for (const f of appleDouble) {
      expect(basename(f)).toMatch(/^\._.+\.fits?$/i);
      expect(frames.has(resolve(f))).toBe(false);
      // small junk, not a FITS file
      expect((await stat(f)).size).toBeLessThan(4096);
      expect((await readFile(f)).toString("ascii", 0, 6)).not.toBe("SIMPLE");
      // next to a real frame of the same name
      expect(frames.has(resolve(dirname(f), basename(f).slice(2)))).toBe(true);
    }
    for (const f of n.frames) expect(basename(f).startsWith("._")).toBe(false);
  }, SLOW);
});
