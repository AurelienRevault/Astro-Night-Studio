// SPDX-FileCopyrightText: 2026 Aurélien Revault d'Allonnes and contributors
// SPDX-License-Identifier: AGPL-3.0-or-later

import { cp, mkdir, mkdtemp, readdir, rename, rm, rmdir, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { beforeEach, describe, expect, it } from "vitest";
import { fitsFrame, type SyntheticStar } from "@astro-night-studio/testkit";
import { addReferencedNight, analyzeEntry, framesFolders, inspectFrames, loadLibrary, copyFramesIntoLibrary, deleteNightFiles, ignoreNight, unignoreNight, relocateAppFolderNights, saveLibrary, syncLibraryFolder, syncOrganizedNights, type Settings } from "../src/index";

/** A small Vespera-like raw frame: 16-bit, GBRG, background, noise and 12 round stars. */
const STARS: SyntheticStar[] = Array.from({ length: 12 }, (_, k) => ({ x: 20 + (k % 4) * 60, y: 20 + Math.floor(k / 4) * 50, flux: 38_000, fwhmPx: 4.7 }));
function fakeFrame(timeIso: string, seed: number): Buffer {
  return fitsFrame({ width: 240, height: 160, skyAdu: 300, noiseAdu: 7, stars: STARS, timeUtc: new Date(`${timeIso}Z`), seed });
}

let root: string;
let settings: Settings;
let place: { libraryRoot: string; objectName: string; date: string };

beforeEach(async () => {
  root = await mkdtemp(join(tmpdir(), "ans-lib-"));
  process.env["ASTRO_CONFIG_DIR"] = join(root, "config");
  settings = { version: 1, language: "en", libraryPath: join(root, "Nights"), sites: [], defaultSiteId: null } as Settings;
  place = { libraryRoot: join(root, "Nights"), objectName: "M31", date: "2026-08-09" };
});

async function writeFrames(folder: string, start: string, count: number) {
  await mkdir(folder, { recursive: true });
  for (let i = 0; i < count; i++) {
    const t = new Date(Date.parse(start) + i * 12_000).toISOString().slice(0, 19);
    await writeFile(join(folder, `img-${String(i).padStart(4, "0")}.fits`), fakeFrame(t, i + 1));
  }
}

describe("library", () => {
  it("UC01.2.1 references dropped frames where they are (sessions named), and analyzes them", async () => {
    const drop = join(root, "Downloads", "vespera");
    await writeFrames(join(drop, "lights"), "2026-08-09T22:44:00Z", 8);
    await writeFrames(join(drop, "lights_2"), "2026-08-10T00:10:00Z", 6);

    const lib = await loadLibrary();
    const seen = await inspectFrames([drop], lib, "Europe/Paris");
    expect(seen.frames).toHaveLength(14);
    expect(seen.sessions.map((s) => s.name)).toEqual(["lights", "lights_2"]);
    expect(seen.objectName).toBe("M31");
    expect(seen.date).toBe("2026-08-09");
    expect(seen.totalExposureS).toBe(140);

    const entry = await addReferencedNight(lib, seen.frames, null, place);
    await analyzeEntry(entry, { settings });
    await saveLibrary(lib);

    // nothing was moved or written next to the frames; the night's folder is in the library
    expect((await readdir(join(drop, "lights"))).every((f) => f.endsWith(".fits"))).toBe(true);
    expect(entry.dataDir).toBe(join(root, "Nights", "M31", "2026-08-09"));
    expect(await readdir(entry.dataDir)).toEqual(["astro-night-studio"]);
    expect((await readdir(join(entry.dataDir, "astro-night-studio"))).sort()).toEqual(["diagnostic.json", "frames.json"]);
    expect(entry.card!.date).toBe("2026-08-09");
    expect(entry.card!.frameCount).toBe(14);
    expect(entry.card!.sessionCount).toBe(2);
    expect(entry.card!.strip).toHaveLength(10);

    // the same frames dropped again are reported as already in the library
    const again = await inspectFrames([join(drop, "lights")], await loadLibrary(), "Europe/Paris");
    expect(again.overlaps).toEqual([{ id: entry.id, count: 8 }]);

    // the same frames copied elsewhere: different paths, same hours
    await cp(join(drop, "lights"), join(root, "copy", "lights"), { recursive: true });
    const copied = await inspectFrames([join(root, "copy")], await loadLibrary(), "Europe/Paris");
    expect(copied.overlaps).toEqual([]);
    expect(copied.sameHours).toEqual([{ id: entry.id, date: "2026-08-09" }]);
  });

  it("rebuilds the index from the library folder if it is lost", async () => {
    const drop = join(root, "Downloads", "vespera");
    await writeFrames(join(drop, "lights"), "2026-08-09T22:44:00Z", 4);
    const lib = await loadLibrary();
    const entry = await addReferencedNight(lib, (await inspectFrames([drop], lib, "Europe/Paris")).frames, null, place);
    await analyzeEntry(entry, { settings });
    await saveLibrary(lib);

    await rm(join(root, "config", "library.json"));
    const rebuilt = await loadLibrary();
    expect(rebuilt.nights).toHaveLength(0);
    const added = await syncLibraryFolder(rebuilt, settings);
    expect(added.map((n) => [n.id, n.mode])).toEqual([[entry.id, "referenced"]]);
    expect(added[0]!.frames).toEqual(entry.frames);
    expect(added[0]!.status).toBe("ready");
    expect(added[0]!.card!.frameCount).toBe(4);
    expect(await syncLibraryFolder(rebuilt, settings)).toHaveLength(0);
  });

  it("moves nights kept in the app's data folder by early versions into the library", async () => {
    const drop = join(root, "Downloads", "vespera");
    await writeFrames(join(drop, "lights"), "2026-08-09T22:44:00Z", 2);
    const lib = await loadLibrary();
    const frames = (await inspectFrames([drop], lib, "Europe/Paris")).frames;
    // as an early version made it: the night's files in <config>/nights/<id>
    const entry = await addReferencedNight(lib, frames, null, { ...place, libraryRoot: join(root, "config", "nights-tmp") });
    const legacy = join(root, "config", "nights", entry.id);
    await mkdir(join(root, "config", "nights"), { recursive: true });
    await rename(entry.dataDir, legacy);
    entry.dataDir = legacy;
    await analyzeEntry(entry, { settings });

    await mkdir(join(root, "Nights"), { recursive: true });
    expect(await relocateAppFolderNights(lib, settings)).toBe(1);
    expect(entry.dataDir).toBe(join(root, "Nights", "M31", "2026-08-09"));
    expect((await readdir(join(entry.dataDir, "astro-night-studio"))).sort()).toEqual(["diagnostic.json", "frames.json"]);
    expect(await readdir(join(root, "config", "nights"))).toEqual([]);
  });

  it("gives a second night of the same object and date its own folder", async () => {
    const drop = join(root, "Downloads", "vespera");
    await writeFrames(join(drop, "lights"), "2026-08-09T22:44:00Z", 2);
    const lib = await loadLibrary();
    const frames = (await inspectFrames([drop], lib, "Europe/Paris")).frames;
    const a = await addReferencedNight(lib, frames, null, place);
    const b = await addReferencedNight(lib, frames, null, place);
    expect(a.dataDir.endsWith("2026-08-09")).toBe(true);
    expect(b.dataDir.endsWith("2026-08-09_2")).toBe(true);
    expect(b.folder).toEqual({ date: "2026-08-09", object: "M31" });
  });

  it("copies the frames into lights folders, keeping the originals and the measurements", async () => {
    const drop = join(root, "Downloads", "vespera");
    await writeFrames(join(drop, "b-second"), "2026-08-10T00:10:00Z", 3);
    await writeFrames(join(drop, "a-first"), "2026-08-09T22:44:00Z", 4);
    const lib = await loadLibrary();
    const entry = await addReferencedNight(lib, (await inspectFrames([drop], lib, "Europe/Paris")).frames, null, place);
    await analyzeEntry(entry, { settings });
    const progress: number[] = [];
    await copyFramesIntoLibrary(entry, (done) => progress.push(done));

    expect(progress).toEqual([1, 2, 3, 4, 5, 6, 7]);
    expect(entry.mode).toBe("organized");
    expect((await readdir(entry.dataDir)).sort()).toEqual(["astro-night-studio", "lights", "lights_2"]);
    expect(await readdir(join(entry.dataDir, "astro-night-studio"))).toEqual(["diagnostic.json"]);
    expect(await readdir(join(entry.dataDir, "lights"))).toHaveLength(4);
    expect(await readdir(join(entry.dataDir, "lights_2"))).toHaveLength(3);
    expect(await readdir(join(drop, "a-first"))).toHaveLength(4); // originals untouched

    // the analysis of the organized night reuses every measurement
    const again = await analyzeEntry(entry, { settings });
    expect(again.kind === "raw-frames" && again.measuredNow).toBe(0);
    expect(again.kind === "raw-frames" && again.reused).toBe(7);
  });

  it("removes only its own files when a night is removed", async () => {
    const drop = join(root, "Downloads", "vespera");
    await writeFrames(join(drop, "lights"), "2026-08-09T22:44:00Z", 2);
    const lib = await loadLibrary();
    const entry = await addReferencedNight(lib, (await inspectFrames([drop], lib, "Europe/Paris")).frames, null, place);
    await analyzeEntry(entry, { settings });
    await writeFile(join(entry.dataDir, "notes.txt"), "mine");
    await deleteNightFiles(entry);
    expect(await readdir(entry.dataDir)).toEqual(["notes.txt"]);
    // without the user's file, the night's folder and its empty object folder go too
    await rm(join(entry.dataDir, "notes.txt"));
    const other = await addReferencedNight(lib, entry.frames!, null, place);
    await deleteNightFiles(other);
    expect(await readdir(join(root, "Nights"))).toEqual([]);
    expect(await readdir(join(drop, "lights"))).toHaveLength(2);
  });

  it("finds the nights already organized in the library folder", async () => {
    await writeFrames(join(root, "Nights", "M31", "2026-08-09", "lights"), "2026-08-09T22:44:00Z", 3);
    const lib = await loadLibrary();
    const added = await syncOrganizedNights(lib, settings);
    expect(added).toHaveLength(1);
    expect(added[0]!.mode).toBe("organized");
    expect(added[0]!.status).toBe("new");
    expect(added[0]!.folder).toEqual({ date: "2026-08-09", object: "M31" });
    expect(await syncOrganizedNights(lib, settings)).toHaveLength(0);

    // the folder renamed by hand: the index follows
    await rename(join(root, "Nights", "M31", "2026-08-09"), join(root, "Nights", "M31", "2026-08-08"));
    const renamed = await syncLibraryFolder(lib, settings);
    expect(renamed.map((n) => n.folder?.date)).toEqual(["2026-08-08"]);
    expect(lib.nights.map((n) => n.folder?.date)).toEqual(["2026-08-08"]);
  });

  it("ignores a night without touching its folder", async () => {
    const night = join(root, "Nights", "M31", "2026-08-09");
    await writeFrames(join(night, "lights"), "2026-08-09T22:44:00Z", 2);
    const lib = await loadLibrary();
    const [entry] = await syncLibraryFolder(lib, settings);
    ignoreNight(lib, entry!.id);
    expect(lib.nights).toHaveLength(0);
    expect(await readdir(join(night, "lights"))).toHaveLength(2);
    // the scan does not bring it back…
    expect(await syncLibraryFolder(lib, settings)).toHaveLength(0);
    // …until it is no longer ignored
    unignoreNight(lib, night);
    expect((await syncLibraryFolder(lib, settings)).map((n) => n.dataDir)).toEqual([night]);
  });

  it("moves the analysis files written at the root of a night folder into the app's subfolder", async () => {
    const night = join(root, "Nights", "M31", "2026-08-09");
    await writeFrames(join(night, "lights"), "2026-08-09T22:44:00Z", 3);
    const lib = await loadLibrary();
    const [entry] = await syncLibraryFolder(lib, settings);
    await analyzeEntry(entry!, { settings });
    // as an early version left it: diagnostic.json at the root of the night folder
    await rename(join(night, "astro-night-studio", "diagnostic.json"), join(night, "diagnostic.json"));
    await rmdir(join(night, "astro-night-studio"));
    await writeFile(join(night, "my-notes.txt"), "kept");

    await syncLibraryFolder(await loadLibrary(), settings);
    expect((await readdir(night)).sort()).toEqual(["astro-night-studio", "lights", "my-notes.txt"]);
    expect(await readdir(join(night, "astro-night-studio"))).toEqual(["diagnostic.json"]);
  });
});

describe("F03.2 Night page: where the frames are", () => {
  it("UC03.2.4 records the folders the user dropped or chose, a file standing for its folder", async () => {
    const drop = join(root, "Downloads", "vespera");
    await writeFrames(join(drop, "lights"), "2026-08-09T22:44:00Z", 3);
    const other = join(root, "Other");
    await writeFrames(other, "2026-08-09T23:30:00Z", 2);
    const lib = await loadLibrary();

    const seen = await inspectFrames([drop, join(other, "img-0000.fits")], lib, "Europe/Paris");
    expect(seen.sources).toEqual([drop, other]);

    const entry = await addReferencedNight(lib, seen.frames, null, { ...place, sources: seen.sources });
    expect(entry.sources).toEqual([drop, other]);
    expect(framesFolders(entry)).toEqual([drop, other]);
  });

  it("UC03.2.4 keeps the chosen folders when the index is rebuilt from the library folder", async () => {
    const drop = join(root, "Downloads", "vespera");
    await writeFrames(join(drop, "lights"), "2026-08-09T22:44:00Z", 2);
    const lib = await loadLibrary();
    const seen = await inspectFrames([drop], lib, "Europe/Paris");
    await addReferencedNight(lib, seen.frames, null, { ...place, sources: seen.sources });
    await saveLibrary(lib);

    await rm(join(root, "config", "library.json"));
    const rebuilt = await loadLibrary();
    const [added] = await syncLibraryFolder(rebuilt, settings);
    expect(framesFolders(added!)).toEqual([drop]);
  });

  it("UC03.2.4 nights added before: the folder holding all their frames; frames in the library: the night folder", async () => {
    const drop = join(root, "Downloads", "vespera");
    await writeFrames(join(drop, "lights"), "2026-08-09T22:44:00Z", 2);
    await writeFrames(join(drop, "lights_2"), "2026-08-10T00:10:00Z", 2);
    const lib = await loadLibrary();
    const entry = await addReferencedNight(lib, (await inspectFrames([drop], lib, "Europe/Paris")).frames, null, place);
    expect(entry.sources).toBeUndefined();
    expect(framesFolders(entry)).toEqual([drop]);

    const one = { ...entry, frames: entry.frames!.filter((f) => dirname(f) === join(drop, "lights")) };
    expect(framesFolders(one)).toEqual([join(drop, "lights")]);

    expect(framesFolders({ ...entry, mode: "organized", frames: null, sources: [drop] })).toEqual([entry.dataDir]);
  });
});
