// SPDX-FileCopyrightText: 2026 Aurélien Revault d'Allonnes and contributors
// SPDX-License-Identifier: AGPL-3.0-or-later

import type { DegradationCause, NightEventKind, SiteSource, Verdict } from "@astro-night-studio/core";

/** A formatted time and a "to" connector, so each language can build its own phrases. */
export interface Messages {
  /** BCP 47 locale used by Intl for numbers. */
  locale: string;
  /** "23 h 10" (fr), "23:10" (en, es). */
  time(hours: number, minutes: string): string;
  /** "3 h 17" (fr), "3 h 17 min" (en, es). */
  duration(hours: number, minutes: number): string;
  cardinal: { north: string; south: string; east: string; west: string };
  /** Verdict as an adjective qualifying "the night" (feminine in fr and es). */
  verdict: Record<Verdict, string>;
  cause: Record<DegradationCause, (moonPct: number) => string>;
  event: Record<NightEventKind, string>;
  siteSource: Record<SiteSource, string>;
  summary: {
    allNight(verdict: string, cause: string | null): string;
    /** First stretch: "Good until 01:30". */
    until(verdict: string, time: string, hour: number): string;
    /** Following stretch: ", then poor until 03:10 (clouds passing)". */
    then(verdict: string, until: { time: string; hour: number } | null, cause: string | null): string;
    end: string;
    cloudsFromTo(from: string, to: string, fromHour: number, toHour: number): string;
    cloudsFrom(from: string, hour: number): string;
    cloudsIntro: string;
    gap(from: string, to: string, fromHour: number, toHour: number): string;
    gaps(list: string): string;
  };
}
