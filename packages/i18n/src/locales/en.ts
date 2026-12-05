// SPDX-FileCopyrightText: 2026 Aurélien Revault d'Allonnes and contributors
// SPDX-License-Identifier: AGPL-3.0-or-later

import type { Messages } from "../types";

export const en: Messages = {
  locale: "en-GB",
  time: (h, m) => `${String(h).padStart(2, "0")}:${m}`,
  duration: (h, m) => (h === 0 ? `${m} min` : `${h} h ${String(m).padStart(2, "0")} min`),
  cardinal: { north: "N", south: "S", east: "E", west: "W" },
  verdict: { good: "good", fair: "fair", poor: "poor" },
  cause: {
    clouds: () => "clouds passing",
    moonrise: (p) => `the Moon rises, ${p}% illuminated`,
    "moon-climbing": (p) => `the Moon is climbing, ${p}% illuminated`,
    "bright-moon": (p) => `the Moon is high, ${p}% illuminated`,
    dawn: () => "dawn is approaching",
    "sky-brightening": () => "the sky is brightening",
  },
  event: {
    moonrise: "moonrise",
    moonset: "moonset",
    "astronomical-dusk": "end of astronomical twilight",
    "astronomical-dawn": "start of astronomical dawn",
    clouds: "clouds",
    gap: "interruption",
  },
  siteSource: {
    night: "site chosen for this night",
    "fits-header": "FITS header",
    "default-site": "default site",
    fallback: "approximate (centre of France)",
    "command-line": "command line",
  },
  summary: {
    allNight: (v, cause) => `${v} all night${cause ? ` (${cause})` : ""}.`,
    until: (v, t) => `${v} until ${t}`,
    then: (v, until, cause) => `, then ${v}${until ? ` until ${until.time}` : ""}${cause ? ` (${cause})` : ""}`,
    end: ".",
    cloudsIntro: "Clouds ",
    cloudsFromTo: (a, b) => `from ${a} to ${b}`,
    cloudsFrom: (a) => `from ${a} onwards`,
    gap: (a, b) => `Interruption from ${a} to ${b}.`,
    gaps: (list) => `Interruptions: ${list}.`,
  },
};
