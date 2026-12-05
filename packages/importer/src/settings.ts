// SPDX-FileCopyrightText: 2026 Aurélien Revault d'Allonnes and contributors
// SPDX-License-Identifier: AGPL-3.0-or-later

import { mkdir, readFile, rm, writeFile } from "node:fs/promises";
import { homedir } from "node:os";
import { ownFileToRead, ownFileToWrite } from "./nightFolder";
import { basename, dirname, join } from "node:path";
import { FALLBACK_OBSERVER, isValidSite, parseAngle, type ObservingSite, type Observer, type SiteSource } from "@astro-night-studio/core";
import type { FitsHeader } from "@astro-night-studio/instruments";

/**
 * User settings, stored in the user's configuration folder (see `configDir`), never next to
 * the code or the data: on Windows %APPDATA%\astro-night-studio\settings.json.
 * Human-readable and editable by hand; the user interface will edit them later.
 */
export interface Settings {
  version: 1;
  /** User interface language ("en", "fr", "es"); null = follow the operating system. */
  language: string | null;
  /** Folder holding the nights (<library>/<Object>/<YYYY-MM-DD>), e.g. C:\Astro\Nights. */
  libraryPath: string | null;
  sites: ObservingSite[];
  /** Identifier of the site used when a night does not specify one. */
  defaultSiteId: string | null;
}

/** Per-night settings (night.json, in the night folder: they travel with the data). */
export interface NightSettings {
  /** Site of this night, when it differs from the default site. */
  siteId?: string;
}

export const APP_ID = "astro-night-studio";
/** Identifier used by early development versions, whose settings are imported once. */
const LEGACY_APP_IDS = ["astro-app"];
export const SETTINGS_FILE = "settings.json";
export const NIGHT_SETTINGS_FILE = "night.json";
const EMPTY: Settings = { version: 1, language: null, libraryPath: null, sites: [], defaultSiteId: null };

/** Names recognized for the folder that holds the nights (English, plus legacy French). */
const NIGHTS_FOLDER_NAMES = ["nights", "nuits"];

/**
 * Per-user configuration folder, following each system's convention (the same folder Electron
 * uses for app data): %APPDATA%\astro-night-studio on Windows, ~/Library/Application Support/astro-night-studio
 * on macOS, $XDG_CONFIG_HOME/astro-night-studio (or ~/.config/astro-night-studio) on Linux.
 * ASTRO_CONFIG_DIR overrides it (tests, portable setups).
 */
export function configDir(appId = APP_ID): string {
  const override = process.env["ASTRO_CONFIG_DIR"];
  if (override) return appId === APP_ID ? override : join(override, "..", appId);
  if (process.platform === "win32") return join(process.env["APPDATA"] ?? join(homedir(), "AppData", "Roaming"), appId);
  if (process.platform === "darwin") return join(homedir(), "Library", "Application Support", appId);
  return join(process.env["XDG_CONFIG_HOME"] ?? join(homedir(), ".config"), appId);
}

export function settingsPath(): string {
  return join(configDir(), SETTINGS_FILE);
}

/**
 * Data root from a night folder (…/Nights/M31/2026-08-09) or from the nights folder
 * itself (…/Nights): the folder that contains the nights folder.
 */
export function dataRootOf(path: string): string {
  let p = path.replace(/[\\/]+$/, "");
  for (let i = 0; i < 4; i++) {
    if (NIGHTS_FOLDER_NAMES.includes(basename(p).toLowerCase())) return dirname(p);
    p = dirname(p);
  }
  return dirname(path);
}

async function readJson<T>(path: string): Promise<T | null> {
  try {
    return JSON.parse(await readFile(path, "utf8")) as T;
  } catch (e) {
    if ((e as NodeJS.ErrnoException).code === "ENOENT") return null;
    throw new Error(`Unreadable settings file (${path}): ${(e as Error).message}`);
  }
}

export async function saveSettings(s: Settings): Promise<string> {
  await mkdir(configDir(), { recursive: true });
  await writeFile(settingsPath(), JSON.stringify(s, null, 2) + "\n", "utf8");
  return settingsPath();
}

/**
 * Loads the user settings. If there are none yet, settings from earlier development versions are
 * imported once, so nothing has to be typed again: first from their configuration folder, then,
 * if `legacyHint` (a night or library folder) is given, from the data root (settings.json, or
 * the French reglages.json).
 */
export async function loadSettings(legacyHint?: string): Promise<Settings> {
  const current = await readJson<Settings>(settingsPath());
  if (current) return { ...EMPTY, ...current };
  for (const id of LEGACY_APP_IDS) {
    const old = await readJson<Settings>(join(configDir(id), SETTINGS_FILE));
    if (old) {
      const migrated = { ...EMPTY, ...old };
      await saveSettings(migrated);
      return migrated;
    }
  }
  if (!legacyHint) return { ...EMPTY };
  const root = dataRootOf(legacyHint);
  for (const name of [SETTINGS_FILE, "reglages.json"]) {
    const legacy = await readJson<Partial<Settings>>(join(root, name));
    if (!legacy) continue;
    const migrated: Settings = { ...EMPTY, ...legacy, version: 1, libraryPath: legacy.libraryPath ?? libraryPathOf(legacyHint) };
    await saveSettings(migrated);
    return migrated;
  }
  return { ...EMPTY };
}

/** The nights folder containing a night folder or equal to it, if it can be recognized. */
function libraryPathOf(path: string): string | null {
  let p = path.replace(/[\\/]+$/, "");
  for (let i = 0; i < 4; i++) {
    if (NIGHTS_FOLDER_NAMES.includes(basename(p).toLowerCase())) return p;
    p = dirname(p);
  }
  return null;
}

export async function loadNightSettings(nightDir: string): Promise<NightSettings> {
  return (await readJson<NightSettings>(await ownFileToRead(nightDir, NIGHT_SETTINGS_FILE))) ?? {};
}

export async function saveNightSettings(nightDir: string, s: NightSettings): Promise<void> {
  await writeFile(await ownFileToWrite(nightDir, NIGHT_SETTINGS_FILE), JSON.stringify(s, null, 2) + "\n", "utf8");
  await rm(join(nightDir, NIGHT_SETTINGS_FILE), { force: true });
}

/** Adds or replaces a site; the first saved site becomes the default site. */
export function upsertSite(s: Settings, site: ObservingSite, makeDefault = false): Settings {
  if (!isValidSite(site.latitudeDeg, site.longitudeDeg)) {
    throw new Error("Invalid coordinates: latitude must be between -90 and 90, longitude between -180 and 180.");
  }
  const sites = [...s.sites.filter((x) => x.id !== site.id), site];
  return { ...s, sites, defaultSiteId: makeDefault || !s.defaultSiteId ? site.id : s.defaultSiteId };
}

/** Position keywords written by some instruments and capture software (not the Vespera 2). */
const HEADER_KEYS = {
  lat: ["SITELAT", "OBSLAT", "LAT-OBS", "LATITUDE", "OBSGEO-B"],
  lon: ["SITELONG", "SITELON", "OBSLONG", "LONG-OBS", "LONGITUD", "OBSGEO-L"],
  elev: ["SITEELEV", "OBSELEV", "ALT-OBS", "OBSGEO-H"],
};

/** Site read from the FITS header, if present. Longitude is positive towards the east. */
export function siteFromHeader(header: FitsHeader): Pick<Observer, "latitudeDeg" | "longitudeDeg" | "elevationM"> | null {
  const first = (keys: string[]) => keys.map((k) => header[k]).find((v) => v !== undefined && typeof v !== "boolean") as string | number | undefined;
  const lat = first(HEADER_KEYS.lat);
  const lon = first(HEADER_KEYS.lon);
  if (lat === undefined || lon === undefined) return null;
  const latitudeDeg = parseAngle(lat);
  const longitudeDeg = parseAngle(lon);
  if (latitudeDeg === null || longitudeDeg === null || !isValidSite(latitudeDeg, longitudeDeg)) return null;
  const elev = Number(first(HEADER_KEYS.elev) ?? 0);
  return { latitudeDeg, longitudeDeg, elevationM: Number.isFinite(elev) ? elev : 0 };
}

export interface ResolvedSite {
  observer: Observer;
  source: SiteSource;
  /** Name of the saved site, if any. */
  name: string | null;
}

/**
 * Site of a night, in this order: site chosen for the night (night.json), site written in
 * the FITS header, default site from the settings, and finally the approximate fallback (reported).
 */
export async function resolveSite(nightDir: string, header: FitsHeader | undefined, settings: Settings): Promise<ResolvedSite> {
  const byId = (id: string | null | undefined) => settings.sites.find((s) => s.id === id) ?? null;
  const fallbackTz = byId(settings.defaultSiteId)?.timeZone ?? FALLBACK_OBSERVER.timeZone;

  const night = await loadNightSettings(nightDir);
  const nightSite = byId(night.siteId);
  if (night.siteId && !nightSite) throw new Error(`Night ${nightDir} refers to site "${night.siteId}", which is not in the settings.`);
  if (nightSite) return { observer: nightSite, source: "night", name: nightSite.name };

  const fromHeader = header ? siteFromHeader(header) : null;
  if (fromHeader) return { observer: { ...fromHeader, timeZone: fallbackTz }, source: "fits-header", name: null };

  const def = byId(settings.defaultSiteId);
  if (def) return { observer: def, source: "default-site", name: def.name };

  return { observer: FALLBACK_OBSERVER, source: "fallback", name: null };
}
