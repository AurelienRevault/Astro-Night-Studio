// SPDX-FileCopyrightText: 2026 Aurélien Revault d'Allonnes and contributors
// SPDX-License-Identifier: AGPL-3.0-or-later

import { formatDuration, formatTime, renderNightSummary, type Lang } from "@astro-night-studio/i18n";
import type { NightSummary } from "@astro-night-studio/core";
import type { SerializedSummary } from "@astro-night-studio/desktop/src/api";

const LOCALE: Record<Lang, string> = { en: "en-GB", fr: "fr-FR", es: "es-ES" };

/** "Saturday 9 August 2026" — the evening the night started. */
export function nightDate(date: string, lang: Lang, withWeekday = true): string {
  const d = new Date(`${date}T12:00:00Z`);
  return new Intl.DateTimeFormat(LOCALE[lang], {
    weekday: withWeekday ? "long" : undefined, day: "numeric", month: "long", year: "numeric", timeZone: "UTC",
  }).format(d);
}

export function shortDate(date: string, lang: Lang): string {
  const d = new Date(`${date}T12:00:00Z`);
  return new Intl.DateTimeFormat(LOCALE[lang], { day: "numeric", month: "short", timeZone: "UTC" }).format(d);
}

export function monthTitle(date: string, lang: Lang): string {
  const d = new Date(`${date}T12:00:00Z`);
  const s = new Intl.DateTimeFormat(LOCALE[lang], { month: "long", year: "numeric", timeZone: "UTC" }).format(d);
  return s.charAt(0).toUpperCase() + s.slice(1);
}

export const duration = (s: number, lang: Lang) => formatDuration(s, lang).replace(/ /g, "\u00a0");
export const clock = (iso: string, tz: string, lang: Lang) => formatTime(new Date(iso), tz, lang).replace(/ /g, "\u00a0");

export function number(v: number, lang: Lang, digits = 1): string {
  return new Intl.NumberFormat(LOCALE[lang], { minimumFractionDigits: digits, maximumFractionDigits: digits }).format(v);
}

export function summaryText(s: SerializedSummary, lang: Lang, tz: string): string {
  const parsed = {
    runs: s.runs.map((r) => ({ ...r, startUtc: new Date(r.startUtc), endUtc: new Date(r.endUtc) })),
    clouds: s.clouds.map((c) => ({ ...c, startUtc: new Date(c.startUtc), endUtc: new Date(c.endUtc) })),
    gaps: s.gaps.map((g) => ({ startUtc: new Date(g.startUtc), endUtc: new Date(g.endUtc) })),
    moonIlluminationPct: s.moonIlluminationPct,
  } as unknown as NightSummary;
  // keep times and their arrows together at the end of a line ("2 h 06", "1 h 42 → 2 h 06")
  return renderNightSummary(parsed, lang, tz).replace(/(\d) h (\d\d)/g, "$1\u00a0h\u00a0$2").replace(/ → /g, "\u00a0→ ");
}
