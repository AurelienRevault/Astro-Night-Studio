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

/**
 * Parses an angle in decimal or sexagesimal degrees:
 * "46.6", "-1.55", "+46 36 00", "46:36:00", "46°36'00\"N", "1°33'W", "4°20'O", "2.4E".
 * S, W and O (French "ouest") give a negative value.
 */
export function parseAngle(value: string | number): number | null {
  if (typeof value === "number") return Number.isFinite(value) ? value : null;
  const s = value.trim().toUpperCase().replace(",", ".");
  if (s === "") return null;
  const negativeLetter = /[SWO]\s*$/.test(s);
  const parts = s.replace(/[NSEWO]\s*$/, "").match(/[+-]?\d+(?:\.\d+)?/g);
  if (!parts || parts.length === 0 || parts.length > 3) return null;
  const [d, m = "0", sec = "0"] = parts;
  const deg = Number(d);
  const abs = Math.abs(deg) + Number(m) / 60 + Number(sec) / 3600;
  const negative = negativeLetter || deg < 0 || d!.startsWith("-");
  return negative ? -abs : abs;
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
