// SPDX-FileCopyrightText: 2026 Aurélien Revault d'Allonnes and contributors
// SPDX-License-Identifier: AGPL-3.0-or-later

import { describe, expect, it } from "vitest";
import { nightDateOf, parseFitsDate, parseFitsHeader, safeFolderName, sampleFrames } from "../src/index";

function header(cards: string[]): Uint8Array {
  const text = [...cards, "END"].map((c) => c.padEnd(80)).join("");
  return new TextEncoder().encode(text.padEnd(2880));
}

describe("FITS header", () => {
  it("reads Vespera 2 headers", () => {
    const h = parseFitsHeader(
      header([
        "SIMPLE  =                    T / file does conform to FITS standard",
        "DATE-OBS= '2026-07-21T00:58:14' / Capture time",
        "EXPOSURE=                  10. / [s] Total Exposure Time",
        "INSTRUME= 'vespera2-d83addf2a682' / VESPERA 2 by Vaonis",
        "BAYERPAT= 'GBRG    '           / Bayer pattern",
        "OBJECT  = 'M31     '           / Object common name",
      ]),
    )!;
    expect(h["SIMPLE"]).toBe(true);
    expect(h["EXPOSURE"]).toBe(10);
    expect(h["BAYERPAT"]).toBe("GBRG");
    expect(h["OBJECT"]).toBe("M31");
    expect(parseFitsDate(h["DATE-OBS"])!.toISOString()).toBe("2026-07-21T00:58:14.000Z");
  });
});

describe("filing", () => {
  it("assigns a frame taken after midnight to the previous night", () => {
    expect(nightDateOf(new Date("2026-08-06T01:24:49Z"), "Europe/Paris")).toBe("2026-08-05");
    expect(nightDateOf(new Date("2026-08-05T22:05:04Z"), "Europe/Paris")).toBe("2026-08-05");
  });
  it("produces folder names without accents or spaces", () => {
    expect(safeFolderName("Nébuleuse du Cœur")).toBe("NebuleuseduCur");
    expect(safeFolderName("M31")).toBe("M31");
  });
  it("samples each session, keeping the first and last frames", () => {
    const frames = Array.from({ length: 100 }, (_, i) => ({ session: i < 60 ? "lights" : "lights_2", i }));
    const s = sampleFrames(frames, 5);
    expect(s.filter((f) => f.session === "lights").map((f) => f.i)).toEqual([0, 15, 30, 44, 59]);
    expect(s.filter((f) => f.session === "lights_2")[0]!.i).toBe(60);
  });
});
