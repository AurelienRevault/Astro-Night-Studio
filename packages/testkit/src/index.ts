// SPDX-FileCopyrightText: 2026 Aurélien Revault d'Allonnes and contributors
// SPDX-License-Identifier: AGPL-3.0-or-later

/** Synthetic frames and nights, and recorded external outputs, for the tests (F15.1). */
import { fileURLToPath } from "node:url";

export { fitsFrame, writeFrame, randomStars, prng, type SyntheticFrame, type SyntheticStar } from "./frame";
export { writeNight, type ScenarioId, type SyntheticNight } from "./night";
export { tiffImage } from "./tiff";

/** Absolute path of a recorded fixture in packages/testkit/fixtures (UC15.1.3). */
export function fixturePath(name: string): string {
  if (/[\\/]|\.\./.test(name)) throw new Error(`fixture name must be a plain file name, got "${name}"`);
  return fileURLToPath(new URL(`../fixtures/${name}`, import.meta.url));
}
