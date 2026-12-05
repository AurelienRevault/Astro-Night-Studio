// SPDX-FileCopyrightText: 2026 Aurélien Revault d'Allonnes and contributors
// SPDX-License-Identifier: AGPL-3.0-or-later

import type { NightAnalysis } from "./analyze";
import { nightDateOf } from "./plan";

/** Problems found when comparing the nights of a library with each other. */
export type LibraryWarning =
  | { kind: "date-mismatch"; night: string; folderDate: string; framesDate: string }
  | { kind: "duplicate"; night: string; sameAs: string };

/**
 * Checks that each night folder holds the frames of that night (the date of the folder matches
 * the date of the frames) and that no two folders hold the same frames.
 */
export function checkLibrary(nights: { name: string; a: NightAnalysis }[]): LibraryWarning[] {
  const warnings: LibraryWarning[] = [];
  const seen = new Map<string, string>();
  for (const { name, a } of nights) {
    if (a.kind !== "raw-frames") continue;
    const frames = a.diagnostic.frames;
    const first = frames[0];
    const last = frames[frames.length - 1];
    if (!first || !last) continue;
    const framesDate = nightDateOf(first.timeUtc, a.site.observer.timeZone);
    if (framesDate !== a.inventory.date) warnings.push({ kind: "date-mismatch", night: name, folderDate: a.inventory.date, framesDate });
    const key = `${first.timeUtc.toISOString()}|${last.timeUtc.toISOString()}|${frames.length}`;
    const other = seen.get(key);
    if (other) warnings.push({ kind: "duplicate", night: name, sameAs: other });
    else seen.set(key, name);
  }
  return warnings;
}
