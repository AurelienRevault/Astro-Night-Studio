// SPDX-FileCopyrightText: 2026 Aurélien Revault d'Allonnes and contributors
// SPDX-License-Identifier: AGPL-3.0-or-later

import { cp, mkdir, mkdtemp, readdir, rename, rm, rmdir, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { beforeEach, describe, expect, it } from "vitest";
import { addReferencedNight, analyzeEntry, inspectFrames, loadLibrary, copyFramesIntoLibrary, deleteNightFiles, ignoreNight, unignoreNight, relocateAppFolderNights, saveLibrary, syncLibraryFolder, syncOrganizedNights, type Settings } from "../src/index";

/** A small Vespera-like raw frame: 16-bit, GBRG, background, noise and a few round stars. */
function fakeFrame(timeIso: string, seed: number): Buffer {
  const w = 240, h = 160;
  const cards = [
    "SIMPLE  =                    T",
    "BITPIX  =                   16",
    "NAXIS   =                    2",
    `NAXIS1  = ${String(w).padStart(20)}`,
    `NAXIS2  = ${String(h).padStart(20)}`,
    "BZERO   =                32768",
    "BSCALE  =                    1",
    `DATE-OBS= '${timeIso}'`,
    "EXPOSURE=                  10.",
    "INSTRUME= 'vespera2-test'",
    "BAYERPAT= 'GBRG    '",
    "OBJECT  = 'M31     '",
    "TEMP    =                 18.0",
    "END",
  ];
  const head = Buffer.from(cards.map((c) => c.padEnd(80)).join("").padEnd(2880));
  const data = Buffer.alloc(Math.ceil((w * h * 2) / 2880) * 2880);
  let r = seed * 9301 + 49297;
  const rand = () => ((r = (r * 9301 + 49297) % 233280) / 233280);
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      let v = 300 + (rand() + rand() + rand() - 1.5) * 14;
      for (let k = 0; k < 12; k++) {
        const cx = 20 + (k % 4) * 60, cy = 20 + Math.floor(k / 4) * 50;
        v += 1500 * Math.exp(-((x - cx) ** 2 + (y - cy) ** 2) / 8);
      }
      data.writeInt16BE(Math.round(v) - 32768, (y * w + x) * 2);
    }
  return Buffer.concat([head, data]);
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
  it("references dropped frames where they are, and analyzes them", async () => {
    const drop = join(root, "Downloads", "vespera");
    await writeFrames(join(drop, "lights"), "2026-08-09T22:44:00Z", 8);
    await writeFrames(join(drop, "lights_2"), "2026-08-10T00:10:00Z", 6);

    const lib = await loadLibrary();
    const seen = await inspectFrames([drop], lib, "Europe/Paris");
    expect(seen.frames).toHaveLength(14);
    expect(seen.sessions).toHaveLength(2);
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
