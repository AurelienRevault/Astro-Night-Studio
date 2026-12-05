// SPDX-FileCopyrightText: 2026 Aurélien Revault d'Allonnes and contributors
// SPDX-License-Identifier: AGPL-3.0-or-later

import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { writeNight, type SyntheticNight } from "@astro-night-studio/testkit";
import { analyzeNight, collectFrames, inspectFrames, isFrameFile, planImport, type Settings } from "../src/index";

const SETTINGS: Settings = { version: 1, language: null, libraryPath: null, sites: [], defaultSiteId: null };

let root = "";
let night: SyntheticNight;
let previousConfigDir: string | undefined;
beforeAll(async () => {
  root = await mkdtemp(join(tmpdir(), "astro-ignore-"));
  previousConfigDir = process.env["ASTRO_CONFIG_DIR"];
  process.env["ASTRO_CONFIG_DIR"] = join(root, "config");
  // frames with a macOS "._" file next to each, plus other files that are not frames
  night = await writeNight(join(root, "Nights"), "macos-files");
  const lights = join(night.dir, "lights");
  await writeFile(join(lights, ".DS_Store"), Buffer.alloc(64));
  await writeFile(join(lights, "preview.jpg"), Buffer.from([0xff, 0xd8, 0xff, 0xe0]));
  await writeFile(join(lights, "preview.tiff"), Buffer.from("II*\0"));
});
afterAll(async () => {
  if (previousConfigDir === undefined) delete process.env["ASTRO_CONFIG_DIR"];
  else process.env["ASTRO_CONFIG_DIR"] = previousConfigDir;
  if (root) await rm(root, { recursive: true, force: true });
});

describe("F01.1 Drop frames and read their headers", () => {
  it("UC01.1.4 tells frames from macOS, preview and system files by their name", () => {
    expect(isFrameFile("img-0001.fits")).toBe(true);
    expect(isFrameFile("IMG-0001.FIT")).toBe(true);
    expect(isFrameFile("frame.fts")).toBe(true);
    expect(isFrameFile("._img-0001.fits")).toBe(false);
    expect(isFrameFile(".DS_Store")).toBe(false);
    expect(isFrameFile("preview.jpg")).toBe(false);
    expect(isFrameFile("00_stack_vespera.tiff")).toBe(false);
  });

  it("UC01.1.4 analyzing a night ignores the macOS ._ files next to its frames", async () => {
    const a = await analyzeNight(night.dir, { observer: night.observer, settings: SETTINGS, save: false });
    expect(a.kind).toBe("raw-frames");
    if (a.kind !== "raw-frames") return;
    expect(a.errors).toEqual([]);
    expect(a.inventory.sessions[0]!.files).toEqual(night.frames);
    expect(a.diagnostic.frames).toHaveLength(night.frames.length);
  });

  it("UC01.1.4 inspecting dropped folders counts only real frames and the other files apart", async () => {
    expect(await collectFrames([night.dir])).toEqual(night.frames);
    const lib = { version: 1, nights: [] } as unknown as Parameters<typeof inspectFrames>[1];
    const inspection = await inspectFrames([night.dir], lib, "UTC");
    expect(inspection.frames).toEqual(night.frames);
    expect(inspection.unreadable).toEqual([]);
    // one "._" file per frame, plus .DS_Store, preview.jpg and preview.tiff
    expect(inspection.ignoredFiles).toBe(night.frames.length + 3);
  });

  it("UC01.1.4 the import plan counts only real frames", async () => {
    const plan = await planImport([join(night.dir, "lights")], join(root, "Library"), "UTC");
    expect(plan).toHaveLength(1);
    expect(plan[0]!.frames).toBe(night.frames.length);
  });
});
