// SPDX-FileCopyrightText: 2026 Aurélien Revault d'Allonnes and contributors
// SPDX-License-Identifier: AGPL-3.0-or-later

import type { InstrumentProfile } from "./types";

/**
 * Vaonis Vespera 2: Sony IMX585 sensor, 250 mm refractor.
 * Values checked against real FITS headers (INSTRUME = 'vespera2-…').
 */
export const vespera2: InstrumentProfile = {
  id: "vaonis-vespera-2",
  name: "Vespera 2",
  maker: "Vaonis",
  sensor: {
    model: "Sony IMX585",
    spccName: null, // to fill in after running `spcc_list oscsensor` in Siril
    pixelSizeUm: 2.9,
    widthPx: 3856,
    heightPx: 2180,
    bayer: "GBRG",
    // OFFSET header value. Frames already have white balance applied,
    // so the green background of a dark sky is lower (about 224 ADU).
    offsetAdu: 240,
  },
  optics: {
    focalMm: 250,
  },
  matches(header) {
    const instrume = String(header["INSTRUME"] ?? "").toLowerCase();
    return instrume.startsWith("vespera2");
  },
  headerKeys: {
    dateObs: "DATE-OBS",
    exposure: "EXPOSURE",
    temperature: "TEMP",
    gain: "GAIN",
    offset: "OFFSET",
    object: "OBJECT",
    bayer: "BAYERPAT",
  },
  quality: {
    // Measured by the imaging module on the darkest M31 night (2026-07-21).
    noiseRef: 7.0,
    skyDarkRawAdu: 224,
    // Fitted on clear M31 frames (07-21, 08-04 before the clouds, 08-09).
    starsNoiseExponent: 0.8,
    targetUsefulHours: 3,
    sensorTempOk: 20,
    sensorTempPenaltyPerDegree: 0.6,
    // 50 mm aperture, 2.39″ per pixel, Gaussian fit: 5.7″ to 6.2″ on the M31 nights of
    // summer 2026, 7″ under a full Moon. 8.5″ is about 50 % softer than the best nights.
    fwhmGoodArcsec: 5.5,
    fwhmPoorArcsec: 8.5,
    // Gaussian fit: 0.14 to 0.16 on most M31 nights, 0.22 on 2026-08-09, up to 0.28 when
    // the target passes near the zenith (fast azimuth tracking).
    elongationGood: 0.15,
    elongationPoor: 0.35,
  },
};
