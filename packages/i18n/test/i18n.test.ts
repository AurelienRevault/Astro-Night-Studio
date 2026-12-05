// SPDX-FileCopyrightText: 2026 Aurélien Revault d'Allonnes and contributors
// SPDX-License-Identifier: AGPL-3.0-or-later

import { describe, expect, it } from "vitest";
import type { NightSummary } from "@astro-night-studio/core";
import { formatCoordinates, formatDuration, formatStars, formatTime, langFromLocale, renderNightSummary, SUPPORTED_LANGS } from "../src/index";

const tz = "Europe/Paris";
const at = (iso: string) => new Date(iso);

/** Night of 2026-08-04: fair, then poor as the Moon climbs, then clouds until the end. */
const moonNight: NightSummary = {
  runs: [
    { verdict: "fair", startUtc: at("2026-08-04T22:18:00Z"), endUtc: at("2026-08-04T23:30:00Z"), cause: null },
    { verdict: "poor", startUtc: at("2026-08-04T23:49:00Z"), endUtc: at("2026-08-05T02:44:00Z"), cause: "moon-climbing" },
  ],
  clouds: [{ startUtc: at("2026-08-05T01:56:00Z"), endUtc: at("2026-08-05T02:44:00Z"), untilEnd: true }],
  gaps: [],
  moonIlluminationPct: 62,
};

describe("languages", () => {
  it("supports English, French and Spanish", () => {
    expect(SUPPORTED_LANGS).toEqual(["en", "fr", "es"]);
    expect(langFromLocale("fr-FR")).toBe("fr");
    expect(langFromLocale("es-MX")).toBe("es");
    expect(langFromLocale("de-DE")).toBe("en");
  });
});

describe("night summary", () => {
  it("renders the same data in each language", () => {
    expect(renderNightSummary(moonNight, "fr", tz)).toBe("Moyenne jusqu'à 1 h 30, puis mauvaise (la Lune monte, éclairée à 62 %). Nuages à partir de 3 h 56.");
    expect(renderNightSummary(moonNight, "en", tz)).toBe("Fair until 01:30, then poor (the Moon is climbing, 62% illuminated). Clouds from 03:56 onwards.");
    expect(renderNightSummary(moonNight, "es", tz)).toBe("Regular hasta la 1:30, luego mala (la Luna sube, iluminada al 62 %). Nubes a partir de las 3:56.");
  });

  it("handles a night that is good throughout, with gaps", () => {
    const s: NightSummary = {
      runs: [{ verdict: "good", startUtc: at("2026-08-09T22:44:00Z"), endUtc: at("2026-08-10T02:47:00Z"), cause: null }],
      clouds: [],
      gaps: [
        { startUtc: at("2026-08-05T23:42:00Z"), endUtc: at("2026-08-06T00:06:00Z") },
        { startUtc: at("2026-08-06T00:34:00Z"), endUtc: at("2026-08-06T01:24:00Z") },
      ],
      moonIlluminationPct: 10,
    };
    expect(renderNightSummary(s, "fr", tz)).toBe("Bonne toute la nuit. Interruptions : 1 h 42 → 2 h 06, 2 h 34 → 3 h 24.");
    expect(renderNightSummary(s, "en", tz)).toBe("Good all night. Interruptions: 01:42 → 02:06, 02:34 → 03:24.");
    expect(renderNightSummary(s, "es", tz)).toBe("Buena toda la noche. Interrupciones: 1:42 → 2:06, 2:34 → 3:24.");
  });
});

describe("formatting", () => {
  it("formats times, durations, stars and coordinates", () => {
    expect(formatTime(at("2026-08-04T21:10:00Z"), tz, "fr")).toBe("23 h 10");
    expect(formatTime(at("2026-08-04T21:10:00Z"), tz, "en")).toBe("23:10");
    expect(formatDuration(11_880, "fr")).toBe("3 h 18");
    expect(formatDuration(11_880, "en")).toBe("3 h 18 min");
    expect(formatDuration(2160, "es")).toBe("36 min");
    expect(formatStars(4.5)).toBe("★★★★½");
    expect(formatStars(3)).toBe("★★★☆☆");
    expect(formatCoordinates({ latitudeDeg: 48.75, longitudeDeg: -4.33 }, "fr")).toBe("48,75° N, 4,33° O");
    expect(formatCoordinates({ latitudeDeg: 48.75, longitudeDeg: -4.33 }, "en")).toBe("48.75° N, 4.33° W");
  });
});

describe("whole-night summary", () => {
  it("gives the cause of a night that is poor from the start", () => {
    const s = {
      runs: [{ verdict: "poor" as const, startUtc: new Date("2026-07-29T22:00:00Z"), endUtc: new Date("2026-07-30T02:00:00Z"), cause: "bright-moon" as const }],
      clouds: [],
      gaps: [],
      moonIlluminationPct: 99,
    };
    expect(renderNightSummary(s, "fr", "Europe/Paris")).toBe("Mauvaise toute la nuit (la Lune est haute, éclairée à 99 %).");
    expect(renderNightSummary(s, "en", "Europe/Paris")).toBe("Poor all night (the Moon is high, 99% illuminated).");
  });
});
