// SPDX-FileCopyrightText: 2026 Aurélien Revault d'Allonnes and contributors
// SPDX-License-Identifier: AGPL-3.0-or-later

import { mkdtemp, mkdir, utimes, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { beforeAll, describe, expect, it } from "vitest";
import { fitsFrame } from "@astro-night-studio/testkit";
import { analyzeNight, readNightFile } from "../src/index";

/** Synthetic Vespera 2 frame (small image, background and noise). */
function fakeFrame(dateObs: string, seed: number): Buffer {
  return fitsFrame({ width: 200, height: 160, noiseAdu: 6, timeUtc: new Date(`${dateObs}Z`), seed });
}

describe("night analysis file", () => {
  let night: string;
  beforeAll(async () => {
    process.env["ASTRO_FORCE_FALLBACK"] = "1";
    const root = await mkdtemp(join(tmpdir(), "astro-night-"));
    process.env["ASTRO_CONFIG_DIR"] = join(root, "config");
    night = join(root, "Nights", "M31", "2026-08-09");
    await mkdir(join(night, "lights"), { recursive: true });
    for (let i = 0; i < 4; i++) {
      await writeFile(join(night, "lights", `img-000${i + 1}.fits`), fakeFrame(`2026-08-09T23:0${i}:00`, i + 1));
    }
  });

  it("stores measurements and diagnostic in diagnostic.json", async () => {
    const a = await analyzeNight(night);
    expect(a.kind).toBe("raw-frames");
    if (a.kind !== "raw-frames") return;
    expect(a.measuredNow).toBe(4);
    const f = (await readNightFile(night))!;
    expect(f.measures.frames).toHaveLength(4);
    expect(f.measures.frames[0]!.file).toBe("lights/img-0001.fits");
    expect(f.diagnostic.frames).toHaveLength(4);
    expect(f.object.catalogId).toBe("M31");
  });

  it("reuses stored measurements and only re-measures a modified frame", async () => {
    const again = await analyzeNight(night);
    expect(again.kind === "raw-frames" && again.measuredNow).toBe(0);
    const later = new Date(Date.now() + 60_000);
    await utimes(join(night, "lights", "img-0002.fits"), later, later);
    const after = await analyzeNight(night);
    expect(after.kind === "raw-frames" && [after.measuredNow, after.reused]).toEqual([1, 3]);
  });

  it("re-measures everything on request", async () => {
    const a = await analyzeNight(night, { remeasure: true });
    expect(a.kind === "raw-frames" && a.measuredNow).toBe(4);
  });
});
