// SPDX-FileCopyrightText: 2026 Aurélien Revault d'Allonnes and contributors
// SPDX-License-Identifier: AGPL-3.0-or-later

import * as A from "astronomy-engine";
import type { Observer } from "./types";

function toAstro(o: Observer): A.Observer {
  return new A.Observer(o.latitudeDeg, o.longitudeDeg, o.elevationM);
}

function altitude(body: A.Body, date: Date, o: Observer): number {
  const obs = toAstro(o);
  const eq = A.Equator(body, date, obs, true, true);
  return A.Horizon(date, obs, eq.ra, eq.dec, "normal").altitude;
}

export function moonAltitudeDeg(date: Date, o: Observer): number {
  return altitude(A.Body.Moon, date, o);
}

export function sunAltitudeDeg(date: Date, o: Observer): number {
  return altitude(A.Body.Sun, date, o);
}

/** Illuminated fraction of the Moon, in percent. */
export function moonIlluminationPct(date: Date): number {
  return A.Illumination(A.Body.Moon, date).phase_fraction * 100;
}

/** Moonrise or moonset between two dates, or null. */
export function moonRiseSet(kind: "rise" | "set", from: Date, to: Date, o: Observer): Date | null {
  const days = (to.getTime() - from.getTime()) / 86_400_000;
  if (days <= 0) return null;
  const t = A.SearchRiseSet(A.Body.Moon, toAstro(o), kind === "rise" ? +1 : -1, from, days);
  return t ? t.date : null;
}

/**
 * Time when the Sun crosses a given altitude between two dates.
 * direction -1: the Sun goes down (end of twilight); +1: it goes up (start of dawn).
 */
export function sunAltitudeCrossing(altDeg: number, direction: 1 | -1, from: Date, to: Date, o: Observer): Date | null {
  const days = (to.getTime() - from.getTime()) / 86_400_000;
  if (days <= 0) return null;
  const t = A.SearchAltitude(A.Body.Sun, toAstro(o), direction, from, days, altDeg);
  return t ? t.date : null;
}

/**
 * Parallactic angle of a sky position, in degrees: the angle between the direction of the pole
 * and the zenith at that position. On an alt-azimuth mount the field turns with it, so its
 * change between two frames is the rotation of the field between them.
 */
export function parallacticAngleDeg(date: Date, o: Observer, raDeg: number, decDeg: number): number {
  const rad = Math.PI / 180;
  const lstDeg = A.SiderealTime(date) * 15 + o.longitudeDeg;
  const h = (lstDeg - raDeg) * rad;
  const lat = o.latitudeDeg * rad;
  const dec = decDeg * rad;
  return Math.atan2(Math.sin(h), Math.tan(lat) * Math.cos(dec) - Math.sin(dec) * Math.cos(h)) / rad;
}
