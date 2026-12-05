// SPDX-FileCopyrightText: 2026 Aurélien Revault d'Allonnes and contributors
// SPDX-License-Identifier: AGPL-3.0-or-later

import { readdir, readFile, stat } from "node:fs/promises";
import { dirname } from "node:path";
import { describe, expect, it } from "vitest";
import { detectInstrument } from "@astro-night-studio/instruments";
import { parseFitsHeader } from "@astro-night-studio/importer";
import { fixturePath } from "../src/index";

describe("F15.1 Synthetic fixtures", () => {
  it("UC15.1.3 recorded outputs are small text files named after their night", async () => {
    const dir = dirname(fixturePath("README.md"));
    const files = (await readdir(dir)).filter((f) => f !== "README.md");
    expect(files.length).toBeGreaterThan(0);
    for (const f of files) {
      expect(f).toMatch(/^\d{4}-\d{2}-\d{2}_/);
      expect((await stat(fixturePath(f))).size).toBeLessThan(512 * 1024);
      expect((await readFile(fixturePath(f))).includes(0)).toBe(false); // text, not an image
    }
    expect(() => fixturePath("../package.json")).toThrow();
  });

  it("UC15.1.3 the recorded Vespera 2 header is read as a Vespera 2 frame", async () => {
    const lines = (await readFile(fixturePath("2026-08-09_img-0001_header.txt"), "ascii")).split(/\r?\n/).filter((l) => l.length);
    const h = parseFitsHeader(Buffer.from(lines.map((l) => l.padEnd(80)).join("").padEnd(2880), "ascii"))!;
    expect(detectInstrument(h)?.id).toBe("vaonis-vespera-2");
    expect(h["NAXIS1"]).toBe(3856);
    expect(h["BAYERPAT"]).toBe("GBRG");
    expect(String(h["INSTRUME"])).toBe("vespera2-000000000000");
  });

  it("UC15.1.3 the recorded Siril sequence lists its 590 frames", async () => {
    const seq = await readFile(fixturePath("2026-06-24_bilan_pp_light_.seq"), "utf8");
    expect(seq.startsWith("#Siril sequence file")).toBe(true);
    expect(seq).toMatch(/^S 'pp_light_' 1 590 590 /m);
    expect(seq.match(/^I \d+ \d/gm)).toHaveLength(590);
  });
});
