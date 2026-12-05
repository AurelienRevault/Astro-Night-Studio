// SPDX-FileCopyrightText: 2026 Aurélien Revault d'Allonnes and contributors
// SPDX-License-Identifier: AGPL-3.0-or-later

/** Bayer matrix, read from the top-left corner (row 0 then row 1). */
export type BayerPattern = "RGGB" | "BGGR" | "GRBG" | "GBRG";

/** Decoded FITS header: keyword → value. */
export type FitsHeader = Record<string, string | number | boolean>;

/**
 * Instrument-specific scoring references. These are practical reference points,
 * to be recalibrated after a few nights.
 */
export interface QualityReference {
  /** Noise (MAD-equivalent of the green pixels) of a frame under a very dark sky. */
  noiseRef: number;
  /** Raw sky background (ADU, green channel) of a frame under a very dark sky. */
  skyDarkRawAdu: number;
  /**
   * Exponent linking the number of detected stars to the noise under a clear sky:
   * stars ∝ noise^-k. Used to tell a brighter sky (Moon, dawn) from a cloud veil.
   */
  starsNoiseExponent: number;
  /** Useful exposure time targeted for a full night, in hours. */
  targetUsefulHours: number;
  /** Sensor temperature up to which there is no penalty, in °C. */
  sensorTempOk: number;
  /** Score penalty per degree above sensorTempOk (out of 10). */
  sensorTempPenaltyPerDegree: number;
  /** Star FWHM scoring 10 (at or below) and 0 (at or above), in arcseconds. */
  fwhmGoodArcsec: number;
  fwhmPoorArcsec: number;
  /** Star elongation scoring 10 (at or below) and 0 (at or above). */
  elongationGood: number;
  elongationPoor: number;
}

export interface InstrumentProfile {
  /** Stable identifier, used in the database and in files. */
  id: string;
  /** Display name. */
  name: string;
  maker: string;
  sensor: {
    model: string;
    /** Exact sensor label in Siril's SPCC database (to check with `spcc_list oscsensor`). */
    spccName: string | null;
    pixelSizeUm: number;
    widthPx: number;
    heightPx: number;
    bayer: BayerPattern;
    /** Black level added by the camera, in ADU (OFFSET header keyword). */
    offsetAdu: number;
  };
  optics: {
    focalMm: number;
  };
  /** Recognizes a file from this instrument from its header. */
  matches(header: FitsHeader): boolean;
  /** Brand-specific FITS header keywords. */
  headerKeys: {
    dateObs: string;
    exposure: string;
    temperature: string | null;
    gain: string | null;
    offset: string | null;
    object: string | null;
    bayer: string | null;
  };
  quality: QualityReference;
}
