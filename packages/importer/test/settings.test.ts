// SPDX-FileCopyrightText: 2026 Aurélien Revault d'Allonnes and contributors
// SPDX-License-Identifier: AGPL-3.0-or-later

import { mkdtemp, mkdir, readFile, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { parseAngle } from "@astro-night-studio/core";
import { dataRootOf, loadSettings, resolveSite, saveNightSettings, saveSettings, siteFromHeader, upsertSite } from "../src/index";

describe("angles", () => {
  it("parses decimal and sexagesimal formats", () => {
    expect(parseAngle("46.6")).toBe(46.6);
    expect(parseAngle("-1,55")).toBe(-1.55);
    expect(parseAngle("+46 36 00")).toBeCloseTo(46.6);
    expect(parseAngle("46:36:00")).toBeCloseTo(46.6);
    expect(parseAngle("48°05'N")).toBeCloseTo(48.0833, 3);
    expect(parseAngle("4°20'O")).toBeCloseTo(-4.3333, 3);
    expect(parseAngle("2.4E")).toBe(2.4);
    expect(parseAngle("n'importe quoi")).toBeNull();
  });
});

describe("observing site", () => {
  it("reads the site from the header when the instrument writes it", () => {
    expect(siteFromHeader({ SITELAT: "+45 45 00", SITELONG: "+04 51 00", SITEELEV: 170 })).toEqual({ latitudeDeg: 45.75, longitudeDeg: 4.85, elevationM: 170 });
    expect(siteFromHeader({ INSTRUME: "vespera2-xxx" })).toBeNull();
  });

  it("finds the data root from a night folder (English or legacy French folder name)", () => {
    expect(dataRootOf(join("C:", "Astro", "Nights", "M31", "2026-08-09"))).toBe(join("C:", "Astro"));
    expect(dataRootOf(join("C:", "Astro", "Nuits", "M31", "2026-08-09"))).toBe(join("C:", "Astro"));
    expect(dataRootOf(join("C:", "Astro", "Nights"))).toBe(join("C:", "Astro"));
  });

  it("applies the order: night, header, default site, fallback", async () => {
    const root = await mkdtemp(join(tmpdir(), "astro-"));
    process.env["ASTRO_CONFIG_DIR"] = join(root, "config");
    const night = join(root, "Nights", "M31", "2026-08-09");
    await mkdir(night, { recursive: true });

    let s = await loadSettings();
    expect((await resolveSite(night, {}, s)).source).toBe("fallback");

    s = upsertSite(s, { id: "maison", name: "Maison", latitudeDeg: 45.75, longitudeDeg: 4.85, elevationM: 170, timeZone: "Europe/Paris" });
    s = upsertSite(s, { id: "bretagne", name: "Bretagne", latitudeDeg: 48.08, longitudeDeg: -4.33, elevationM: 0, timeZone: "Europe/Paris" });
    expect(await saveSettings(s)).toBe(join(root, "config", "settings.json"));
    s = await loadSettings();
    expect(s.defaultSiteId).toBe("maison");
    expect((await resolveSite(night, {}, s)).name).toBe("Maison");

    const h = await resolveSite(night, { SITELAT: 43.6, SITELONG: 1.44 }, s);
    expect(h.source).toBe("fits-header");
    expect(h.observer.latitudeDeg).toBe(43.6);

    // the site chosen for the night wins, even over the header
    await saveNightSettings(night, { siteId: "bretagne" });
    const n = await resolveSite(night, { SITELAT: 43.6, SITELONG: 1.44 }, s);
    expect(n.source).toBe("night");
    expect(n.name).toBe("Bretagne");
  });

  it("imports settings saved by earlier versions at the data root, once", async () => {
    const root = await mkdtemp(join(tmpdir(), "astro-"));
    process.env["ASTRO_CONFIG_DIR"] = join(root, "config");
    const night = join(root, "Nuits", "M31", "2026-08-09");
    await mkdir(night, { recursive: true });
    const legacy = { version: 1, language: "fr", sites: [{ id: "rai", name: "Rai", latitudeDeg: 48.75, longitudeDeg: 0.581, elevationM: 246, timeZone: "Europe/Paris" }], defaultSiteId: "rai" };
    await writeFile(join(root, "settings.json"), JSON.stringify(legacy));

    const s = await loadSettings(night);
    expect(s.defaultSiteId).toBe("rai");
    expect(s.libraryPath).toBe(join(root, "Nuits"));
    expect(JSON.parse(await readFile(join(root, "config", "settings.json"), "utf8")).language).toBe("fr");
  });

  it("rejects impossible coordinates", () => {
    expect(() => upsertSite({ version: 1, language: null, libraryPath: null, sites: [], defaultSiteId: null }, { id: "x", name: "x", latitudeDeg: 95, longitudeDeg: 0, elevationM: 0, timeZone: "UTC" })).toThrow();
  });
});

describe("settings migration", () => {
  it("imports settings from the early development configuration folder", async () => {
    const root = await mkdtemp(join(tmpdir(), "astro-"));
    process.env["ASTRO_CONFIG_DIR"] = join(root, "astro-night-studio");
    await mkdir(join(root, "astro-app"), { recursive: true });
    await writeFile(join(root, "astro-app", "settings.json"), JSON.stringify({ version: 1, language: "fr", libraryPath: "C:\\Astro\\Nuits", sites: [], defaultSiteId: null }));
    const s = await loadSettings();
    expect(s.libraryPath).toBe("C:\\Astro\\Nuits");
    expect(JSON.parse(await readFile(join(root, "astro-night-studio", "settings.json"), "utf8")).language).toBe("fr");
  });
});
