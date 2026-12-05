// SPDX-FileCopyrightText: 2026 Aurélien Revault d'Allonnes and contributors
// SPDX-License-Identifier: AGPL-3.0-or-later

import type { Messages } from "../types";

export const fr: Messages = {
  locale: "fr-FR",
  time: (h, m) => `${h} h ${m}`,
  duration: (h, m) => (h === 0 ? `${m} min` : `${h} h ${String(m).padStart(2, "0")}`),
  cardinal: { north: "N", south: "S", east: "E", west: "O" },
  verdict: { good: "bonne", fair: "moyenne", poor: "mauvaise" },
  cause: {
    clouds: () => "des nuages passent",
    moonrise: (p) => `la Lune se lève, éclairée à ${p} %`,
    "moon-climbing": (p) => `la Lune monte, éclairée à ${p} %`,
    "bright-moon": (p) => `la Lune est haute, éclairée à ${p} %`,
    dawn: () => "l'aube approche",
    "sky-brightening": () => "le ciel s'éclaircit",
  },
  event: {
    moonrise: "lever de Lune",
    moonset: "coucher de Lune",
    "astronomical-dusk": "fin du crépuscule astronomique",
    "astronomical-dawn": "début de l'aube astronomique",
    clouds: "nuages",
    gap: "interruption",
  },
  siteSource: {
    night: "lieu choisi pour cette nuit",
    "fits-header": "en-tête FITS",
    "default-site": "lieu par défaut",
    fallback: "approximatif (centre de la France)",
    "command-line": "ligne de commande",
  },
  summary: {
    allNight: (v, cause) => `${v} toute la nuit${cause ? ` (${cause})` : ""}.`,
    until: (v, t) => `${v} jusqu'à ${t}`,
    then: (v, until, cause) => `, puis ${v}${until ? ` jusqu'à ${until.time}` : ""}${cause ? ` (${cause})` : ""}`,
    end: ".",
    cloudsIntro: "Nuages ",
    cloudsFromTo: (a, b) => `de ${a} à ${b}`,
    cloudsFrom: (a) => `à partir de ${a}`,
    gap: (a, b) => `Interruption de ${a} à ${b}.`,
    gaps: (list) => `Interruptions : ${list}.`,
  },
};
