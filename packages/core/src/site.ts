// SPDX-FileCopyrightText: 2026 Aurélien Revault d'Allonnes and contributors
// SPDX-License-Identifier: AGPL-3.0-or-later

import type { Observer } from "./types";

/** An observing site saved by the user (home, country house, holiday site…). */
export interface ObservingSite extends Observer {
  /** Short identifier, no spaces (e.g. "home"). */
  id: string;
  /** Display name (e.g. "Home"). */
  name: string;
}

/** Where the site used for a night comes from, most reliable first. */
export type SiteSource = "night" | "fits-header" | "default-site" | "fallback" | "command-line";

/** Hemisphere letters allowed for each axis; S, W and O (French and Spanish "ouest"/"oeste") are negative. */
const AXIS_LETTERS = { lat: "NS", lon: "EWO", any: "NSEWO" } as const;
/** Separators between degrees, minutes and seconds. */
const DMS_SEPARATORS = /[\s°º:'"’′”″]+/;

/**
 * Parses an angle in decimal or sexagesimal degrees:
 * "46.6", "-1,55", "+46 36 00", "46:36:00", "46°36'00\"N", "1°33'W", "4°20'O", "2.4E", "S 33.9".
 * S, W and O (French "ouest") or a minus sign give a negative value. Anything it could read wrong
 * is refused (null): a pair of values, a whole word, a letter on both sides or with a minus sign,
 * minutes or seconds of 60 or more, decimals before the last part, a letter of the other axis.
 */
export function parseAngle(value: string | number, axis: keyof typeof AXIS_LETTERS = "any"): number | null {
  if (typeof value === "number") return Number.isFinite(value) ? value : null;
  // a decimal comma only between digits: "46,6" yes, "46.6, -1.55" stays refused
  let s = value.trim().toUpperCase().replace(/(\d),(\d)/g, "$1.$2");
  const letters: string = AXIS_LETTERS[axis];
  let letter: string | null = null;
  const lead = /^([A-Z])\s*/.exec(s);
  if (lead) {
    if (!letters.includes(lead[1]!)) return null;
    letter = lead[1]!;
    s = s.slice(lead[0].length);
  }
  const trail = /\s*([A-Z])$/.exec(s);
  if (trail) {
    if (letter || !letters.includes(trail[1]!)) return null;
    letter = trail[1]!;
    s = s.slice(0, trail.index);
  }
  let sign = 1;
  if (s.startsWith("+") || s.startsWith("-")) {
    if (letter && s.startsWith("-")) return null;
    sign = s.startsWith("-") ? -1 : 1;
    s = s.slice(1);
  }
  const parts = s.split(DMS_SEPARATORS).filter(Boolean);
  if (parts.length === 0 || parts.length > 3) return null;
  if (!parts.every((p, i) => (i === parts.length - 1 ? /^\d+(\.\d+)?$/ : /^\d+$/).test(p))) return null;
  const [deg, min = 0, sec = 0] = parts.map(Number);
  if (min >= 60 || sec >= 60) return null;
  const abs = deg! + min / 60 + sec / 3600;
  return letter && "SWO".includes(letter) ? -abs : sign * abs;
}

/**
 * Splits a latitude and longitude written together, as map apps copy them:
 * "46.6, -1.55", "46.6; -1.55", "48°45'N 0°34'E". Null if it is not a valid pair.
 */
export function parseCoordinates(text: string): { latitudeDeg: number; longitudeDeg: number } | null {
  const t = text.trim();
  const pair =
    t.split(/\s*;\s*/).length === 2
      ? t.split(/\s*;\s*/)
      : t.split(/,\s+/).length === 2
        ? t.split(/,\s+/)
        : (/^(.*?[NS])\s*,?\s*(.+?[EWO])$/i.exec(t)?.slice(1) ?? null);
  if (!pair || pair.length !== 2) return null;
  const lat = parseAngle(pair[0]!, "lat");
  const lon = parseAngle(pair[1]!, "lon");
  if (lat === null || lon === null || !isValidSite(lat, lon)) return null;
  return { latitudeDeg: lat, longitudeDeg: lon };
}

export function isValidSite(lat: number, lon: number): boolean {
  return Number.isFinite(lat) && Number.isFinite(lon) && Math.abs(lat) <= 90 && Math.abs(lon) <= 180;
}

/** Site identifier from a name: "Maison de campagne" → "maison-de-campagne". */
export function siteIdOf(name: string): string {
  return (
    name
      .normalize("NFD")
      .replace(/[̀-ͯ]/g, "")
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-|-$/g, "") || "site"
  );
}
