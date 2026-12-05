// SPDX-FileCopyrightText: 2026 Aurélien Revault d'Allonnes and contributors
// SPDX-License-Identifier: AGPL-3.0-or-later

export * from "./types";
export * from "./sky";
export * from "./site";
export * from "./curve";
export { cloudIntervals, diagnoseNight, scoreNight, SCORE_WEIGHTS, noiseIndex, verdictOf, type DiagnoseOptions, type FrameHeaderInfo } from "./diagnose";

import type { Observer } from "./types";

/**
 * Location used until the user has saved one: centre of France.
 * Good to a few minutes for the Moon and the Sun in France; always reported as approximate.
 */
export const FALLBACK_OBSERVER: Observer = {
  latitudeDeg: 46.6,
  longitudeDeg: 2.4,
  elevationM: 200,
  timeZone: "Europe/Paris",
};
export * from "./registration";
export { parallacticAngleDeg } from "./sky";
