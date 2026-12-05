// SPDX-FileCopyrightText: 2026 Aurélien Revault d'Allonnes and contributors
// SPDX-License-Identifier: AGPL-3.0-or-later

import type { Messages } from "../types";

/** "las 23:10", but "la 1:30" (Spanish uses the singular article for one o'clock). */
const at = (time: string, hour: number) => `${hour === 1 ? "la" : "las"} ${time}`;

export const es: Messages = {
  locale: "es-ES",
  time: (h, m) => `${h}:${m}`,
  duration: (h, m) => (h === 0 ? `${m} min` : `${h} h ${String(m).padStart(2, "0")} min`),
  cardinal: { north: "N", south: "S", east: "E", west: "O" },
  verdict: { good: "buena", fair: "regular", poor: "mala" },
  cause: {
    clouds: () => "pasan nubes",
    moonrise: (p) => `sale la Luna, iluminada al ${p} %`,
    "moon-climbing": (p) => `la Luna sube, iluminada al ${p} %`,
    "bright-moon": (p) => `la Luna está alta, iluminada al ${p} %`,
    dawn: () => "se acerca el amanecer",
    "sky-brightening": () => "el cielo se aclara",
  },
  event: {
    moonrise: "salida de la Luna",
    moonset: "puesta de la Luna",
    "astronomical-dusk": "fin del crepúsculo astronómico",
    "astronomical-dawn": "inicio del alba astronómica",
    clouds: "nubes",
    gap: "interrupción",
  },
  siteSource: {
    night: "lugar elegido para esta noche",
    "fits-header": "cabecera FITS",
    "default-site": "lugar predeterminado",
    fallback: "aproximado (centro de Francia)",
    "command-line": "línea de comandos",
  },
  summary: {
    allNight: (v, cause) => `${v} toda la noche${cause ? ` (${cause})` : ""}.`,
    until: (v, t, h) => `${v} hasta ${at(t, h)}`,
    then: (v, until, cause) => `, luego ${v}${until ? ` hasta ${at(until.time, until.hour)}` : ""}${cause ? ` (${cause})` : ""}`,
    end: ".",
    cloudsIntro: "Nubes ",
    cloudsFromTo: (a, b, ha, hb) => `de ${at(a, ha)} a ${at(b, hb)}`,
    cloudsFrom: (a, h) => `a partir de ${at(a, h)}`,
    gap: (a, b, ha, hb) => `Interrupción de ${at(a, ha)} a ${at(b, hb)}.`,
    gaps: (list) => `Interrupciones: ${list}.`,
  },
};
