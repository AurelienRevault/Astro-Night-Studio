// SPDX-FileCopyrightText: 2026 Aurélien Revault d'Allonnes and contributors
// SPDX-License-Identifier: AGPL-3.0-or-later

import { mkdtemp, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { thumbnailSource } from "../src/index";

async function folder(files: Record<string, number>): Promise<string> {
  const dir = await mkdtemp(join(tmpdir(), "ans-thumb-"));
  for (const [name, size] of Object.entries(files)) await writeFile(join(dir, name), Buffer.alloc(size));
  return dir;
}

describe("thumbnail source", () => {
  it("prefers an exported image, then the last stretched step, then the instrument stack, then a raw stack", async () => {
    const all = { "M31_final.png": 30, "M31_small.jpg": 10, "07_final.fit": 5, "07b_neutre.fit": 5, "03_couleurs.fit": 5, "00_empile_vespera.tiff": 5, "resultat_empile.fit": 5, "descreen_mask_image.fit": 5 };
    expect((await thumbnailSource(await folder(all)))!.file.endsWith("M31_final.png")).toBe(true);
    const { "M31_final.png": _a, "M31_small.jpg": _b, ...noExport } = all;
    const step = (await thumbnailSource(await folder(noExport)))!;
    expect([step.kind, step.file.endsWith("07_final.fit")]).toEqual(["processed", true]);
    expect((await thumbnailSource(await folder({ "03_couleurs.fit": 5, "00_empile_vespera.tiff": 5, "resultat_empile.fit": 5 })))!.kind).toBe("instrument-stack");
    expect((await thumbnailSource(await folder({ "03_couleurs.fit": 5, "resultat_empile.fit": 5 })))!.kind).toBe("raw-stack");
    expect(await thumbnailSource(await folder({ "descreen_mask_image.fit": 5 }))).toBeNull();
  });
});
