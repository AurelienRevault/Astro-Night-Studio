// SPDX-FileCopyrightText: 2026 Aurélien Revault d'Allonnes and contributors
// SPDX-License-Identifier: AGPL-3.0-or-later

import { createRequire } from "node:module";
import type { FrameMeasure, MeasureOptions } from "@astro-night-studio/imaging";
import { measureFramesFallback } from "./measureFallback";

type Measurer = (paths: string[], options: MeasureOptions) => Promise<FrameMeasure[]>;

let cached: { measure: Measurer; native: boolean; reason?: string } | null = null;

/**
 * The Rust module if it is built for this machine, otherwise the TypeScript fallback.
 * `native` tells which one is used; `reason` explains why the native module is missing.
 */
export function getMeasurer(): { measure: Measurer; native: boolean; reason?: string } {
  if (cached) return cached;
  if (process.env["ASTRO_FORCE_FALLBACK"] === "1") {
    cached = { measure: measureFramesFallback, native: false, reason: "TypeScript version forced (ASTRO_FORCE_FALLBACK=1)" };
    return cached;
  }
  try {
    const require = createRequire(import.meta.url);
    const mod = require("@astro-night-studio/imaging") as { measureFrames: Measurer };
    cached = { measure: mod.measureFrames, native: true };
  } catch {
    cached = {
      measure: measureFramesFallback,
      native: false,
      reason: "the native module is not built for this machine (see README, \"Rust module\")",
    };
  }
  return cached;
}
