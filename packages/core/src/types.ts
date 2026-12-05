// SPDX-FileCopyrightText: 2026 Aurélien Revault d'Allonnes and contributors
// SPDX-License-Identifier: AGPL-3.0-or-later

/** Observing location (used for Moon and Sun computations). */
export interface Observer {
  latitudeDeg: number;
  longitudeDeg: number;
  elevationM: number;
  /** IANA time zone used for display (e.g. "Europe/Paris"). */
  timeZone: string;
}

/** A measured frame: header data + measurements from the imaging module. */
export interface FrameRecord {
  /** File path. */
  file: string;
  /** Session folder name ("lights", "lights_2"…). */
  session: string;
  /** Exposure start, UTC. */
  timeUtc: Date;
  exposureS: number;
  tempC: number | null;
  /** Raw sky background (ADU). */
  skyAdu: number;
  /** Noise, MAD-equivalent. */
  noise: number;
  stars: number;
  /** Median FWHM of the stars, in pixels (NaN if not measured). */
  fwhmPx: number;
  /** Median elongation of the stars, 1 − minor / major axis (NaN if not measured). */
  elongation: number;
  /** Brightest stars, (column, row) in pixels, used to align the frames. */
  starPositions: [number, number][];
}

/** Quality verdict of a frame or a stretch of the night. */
export type Verdict = "good" | "fair" | "poor";

/** Quality computed for a frame. */
export interface FrameQuality {
  file: string;
  session: string;
  timeUtc: Date;
  /** Quality index from 0 to 10. */
  index: number;
  /** Index smoothed over a few minutes, for the curve. */
  smoothed: number;
  /** Sky brightness above the dark-sky reference, in ADU. */
  skyExcessAdu: number;
  noise: number;
  stars: number;
  /** Relative transparency: 1 = clear sky for this noise level, < 0.6 = cloud veil. */
  transparency: number;
  /** Relative value of the frame for stacking (1 = reference frame under a dark sky). */
  weight: number;
  /** Median FWHM of the stars, in arcseconds (null if not measured). */
  fwhmArcsec: number | null;
  /** Median elongation of the stars (null if not measured). */
  elongation: number | null;
  /** Position relative to the reference frame (null if the frame could not be aligned). */
  alignment: { rotationDeg: number; dx: number; dy: number } | null;
  moonAltDeg: number;
  sunAltDeg: number;
  verdict: Verdict;
}

export type NightEventKind = "moonrise" | "moonset" | "astronomical-dusk" | "astronomical-dawn" | "clouds" | "gap";

export interface NightEvent {
  kind: NightEventKind;
  startUtc: Date;
  /** End, for events that last (clouds, gap). */
  endUtc?: Date;
  /** Moon illumination for moonrise / moonset, in percent. */
  moonIlluminationPct?: number;
  /** For a gap: the session that resumes after it, if it is a different one. */
  resumedSession?: string;
}

/** Most likely reason why the quality dropped. */
export type DegradationCause = "clouds" | "moonrise" | "moon-climbing" | "bright-moon" | "dawn" | "sky-brightening";

/** A stretch of the night with a constant verdict. */
export interface QualityRun {
  verdict: Verdict;
  startUtc: Date;
  endUtc: Date;
  /** Why the quality dropped at the start of this run (null if it improved or for the first run). */
  cause: DegradationCause | null;
}

/**
 * Language-neutral reading of the night curve. The user interface turns it into a
 * sentence in the user's language (see the i18n package).
 */
export interface NightSummary {
  runs: QualityRun[];
  clouds: { startUtc: Date; endUtc: Date; untilEnd: boolean }[];
  gaps: { startUtc: Date; endUtc: Date }[];
  moonIlluminationPct: number;
}

export interface SessionSummary {
  name: string;
  frames: number;
  startUtc: Date;
  endUtc: Date;
  exposureS: number;
}

/** The criteria of the night score: each one measures a different aspect of the final image. */
export type ScoreCriterionId = "depth" | "sharpness" | "tracking" | "sensor";

export interface ScoreCriterion {
  /** Measured quantity: dark-sky hours, FWHM (″), elongation, sensor °C. */
  value: number | null;
  /** Score out of 10, or null when the quantity could not be measured. */
  score: number | null;
  /** Weight in the night score, 0 to 1 (weights of the unmeasured criteria are shared by the others). */
  weight: number;
}

export interface NightScore {
  /** Score out of 10, rounded to one decimal. */
  score10: number;
  /** Star rating, 0 to 5 in half-star steps. */
  stars5: number;
  criteria: Record<ScoreCriterionId, ScoreCriterion>;
}

export interface NightDiagnostic {
  frames: FrameQuality[];
  sessions: SessionSummary[];
  events: NightEvent[];
  score: NightScore;
  /** Total exposure time, in seconds. */
  totalExposureS: number;
  /** Exposure time of the kept frames (verdict good or fair, no clouds), in seconds. */
  keptExposureS: number;
  /** Dark-sky equivalent exposure time (sum of weight × duration), in seconds. */
  effectiveExposureS: number;
  moonIlluminationPct: number;
  medianTempC: number | null;
  /** Median FWHM of the kept frames, in arcseconds. */
  medianFwhmArcsec: number | null;
  /** Median elongation of the kept frames. */
  medianElongation: number | null;
  /**
   * Part of the field common to every kept frame, 0 to 1 (null if the frames could not be aligned).
   * Shown for information and used for framing, not in the score: it mostly reflects the
   * instrument's dithering, whose amplitude grows with the length of the session.
   */
  commonField: number | null;
  /** Kept frames that could be aligned, 0 to 1. */
  alignedFraction: number | null;
  summary: NightSummary;
  /** Were only some of the night's frames measured? */
  sampled: boolean;
}
