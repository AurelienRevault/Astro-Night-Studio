// SPDX-FileCopyrightText: 2026 Aurélien Revault d'Allonnes and contributors
// SPDX-License-Identifier: AGPL-3.0-or-later

import { OBJECTS, type SkyObject } from "./objects";

export { OBJECTS };
export type { SkyObject, ObjectType } from "./objects";

/** Normalizes a name for lookup: lowercase, no accents, spaces, dashes or apostrophes. */
export function normalizeName(s: string): string {
  return s
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[\s\-_'’.]/g, "")
    .replace(/^messier/, "m");
}

const index = new Map<string, SkyObject>();
for (const o of OBJECTS) {
  for (const key of [o.id, ...Object.values(o.names), ...o.aliases]) {
    if (key) index.set(normalizeName(key), o);
  }
}

/** Finds an object by id, name in any language, or alias ("M31", "M 31", "Andromède", "NGC 224"…). */
export function resolveObject(name: string): SkyObject | null {
  return index.get(normalizeName(name)) ?? null;
}

/** Object name in the requested language, falling back to English. */
export function objectName(obj: SkyObject, lang: string): string {
  return (obj.names as Record<string, string | undefined>)[lang] ?? obj.names.en;
}

/**
 * Field of view of an instrument, in degrees, from its sensor and focal length.
 * Used to choose the background extraction method and the framing variant.
 */
export function fieldOfViewDeg(widthPx: number, heightPx: number, pixelSizeUm: number, focalMm: number) {
  const arcsecPerPx = (206.265 * pixelSizeUm) / focalMm;
  return {
    arcsecPerPx,
    widthDeg: (widthPx * arcsecPerPx) / 3600,
    heightDeg: (heightPx * arcsecPerPx) / 3600,
  };
}

/** Is the object "large" compared to the field (more than 40 % of its width)? */
export function isLargeObject(obj: SkyObject, fieldWidthDeg: number): boolean {
  return obj.sizeArcmin[0] / 60 > 0.4 * fieldWidthDeg;
}

export function objectById(id: string): SkyObject | null {
  return OBJECTS.find((o) => o.id === id) ?? null;
}
