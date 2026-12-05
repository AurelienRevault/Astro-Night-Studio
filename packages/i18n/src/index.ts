// SPDX-FileCopyrightText: 2026 Aurélien Revault d'Allonnes and contributors
// SPDX-License-Identifier: AGPL-3.0-or-later

/**
 * User-facing texts. The rest of the code produces language-neutral data and codes;
 * this package turns them into text in the user's language.
 * Adding a language means adding a file in ./locales and registering it below.
 */
import type { NightEventKind, NightSummary, Observer, SiteSource, Verdict } from "@astro-night-studio/core";
import { en } from "./locales/en";
import { es } from "./locales/es";
import { fr } from "./locales/fr";
import type { Messages } from "./types";

export type { Messages } from "./types";

const LOCALES = { en, fr, es } satisfies Record<string, Messages>;
export type Lang = keyof typeof LOCALES;
export const SUPPORTED_LANGS = Object.keys(LOCALES) as Lang[];
export const DEFAULT_LANG: Lang = "en";

export function isLang(value: string): value is Lang {
  return value in LOCALES;
}

/** Language from a locale such as "fr-FR" or "es"; English if it is not supported. */
export function langFromLocale(locale: string | undefined): Lang {
  const code = (locale ?? "").slice(0, 2).toLowerCase();
  return isLang(code) ? code : DEFAULT_LANG;
}

/** Language of the operating system, as seen by Node. */
export function systemLang(): Lang {
  return langFromLocale(Intl.DateTimeFormat().resolvedOptions().locale);
}

export function messages(lang: Lang): Messages {
  return LOCALES[lang];
}

function hourMinute(date: Date, timeZone: string): { hour: number; minute: string } {
  const parts = new Intl.DateTimeFormat("en-GB", { timeZone, hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).formatToParts(date);
  return {
    hour: Number(parts.find((p) => p.type === "hour")?.value ?? "0"),
    minute: parts.find((p) => p.type === "minute")?.value ?? "00",
  };
}

/** Local time in the user's language: "23 h 10" (fr), "23:10" (en, es). */
export function formatTime(date: Date, timeZone: string, lang: Lang): string {
  const { hour, minute } = hourMinute(date, timeZone);
  return messages(lang).time(hour, minute);
}

/** Duration: "3 h 17" (fr), "3 h 17 min" (en, es), "36 min". */
export function formatDuration(seconds: number, lang: Lang): string {
  const total = Math.round(seconds / 60);
  return messages(lang).duration(Math.floor(total / 60), total % 60);
}

/** Star rating, like a film rating: "★★★★½". Always five positions (☆ for empty ones). */
export function formatStars(stars5: number): string {
  const full = Math.floor(stars5);
  const half = stars5 - full >= 0.5;
  return "★".repeat(full) + (half ? "½" : "") + "☆".repeat(5 - full - (half ? 1 : 0));
}

export function formatNumber(value: number, lang: Lang, fractionDigits = 1): string {
  return new Intl.NumberFormat(messages(lang).locale, { minimumFractionDigits: fractionDigits, maximumFractionDigits: fractionDigits }).format(value);
}

/** "48,75° N, 0,58° E" (fr), "48.75° N, 0.58° E" (en). */
export function formatCoordinates(o: Pick<Observer, "latitudeDeg" | "longitudeDeg">, lang: Lang): string {
  const c = messages(lang).cardinal;
  const f = (v: number) => formatNumber(Math.abs(v), lang, 2);
  return `${f(o.latitudeDeg)}° ${o.latitudeDeg >= 0 ? c.north : c.south}, ${f(o.longitudeDeg)}° ${o.longitudeDeg >= 0 ? c.east : c.west}`;
}

export const verdictLabel = (v: Verdict, lang: Lang) => messages(lang).verdict[v];
export const eventLabel = (k: NightEventKind, lang: Lang) => messages(lang).event[k];
export const siteSourceLabel = (s: SiteSource, lang: Lang) => messages(lang).siteSource[s];

const capitalize = (s: string) => s.charAt(0).toLocaleUpperCase() + s.slice(1);

/**
 * Reading of the night curve as a sentence, e.g.
 * fr: « Moyenne jusqu'à 1 h 30, puis mauvaise (la Lune monte, éclairée à 62 %). Nuages à partir de 3 h 56. »
 * en: "Fair until 01:30, then poor (the Moon is climbing, 62% illuminated). Clouds from 03:56 onwards."
 */
export function renderNightSummary(s: NightSummary, lang: Lang, timeZone: string): string {
  const m = messages(lang);
  if (s.runs.length === 0) return "";
  const t = (d: Date) => ({ time: formatTime(d, timeZone, lang), hour: hourMinute(d, timeZone).hour });

  let sentence: string;
  if (s.runs.length === 1) {
    const only = s.runs[0]!;
    sentence = capitalize(m.summary.allNight(m.verdict[only.verdict], only.cause ? m.cause[only.cause](s.moonIlluminationPct) : null));
  } else {
    const first = s.runs[0]!;
    const end = t(first.endUtc);
    sentence = capitalize(m.summary.until(m.verdict[first.verdict], end.time, end.hour));
    s.runs.slice(1).forEach((run, i) => {
      const isLast = i === s.runs.length - 2;
      const cause = run.cause ? m.cause[run.cause](s.moonIlluminationPct) : null;
      sentence += m.summary.then(m.verdict[run.verdict], isLast ? null : t(run.endUtc), cause);
    });
    sentence += m.summary.end;
  }

  const extra: string[] = [];
  const cloudCited = s.runs.some((r) => r.cause === "clouds");
  if (s.clouds.length && !cloudCited) {
    const spans = s.clouds.map((c) => {
      const a = t(c.startUtc);
      const b = t(c.endUtc);
      return c.untilEnd ? m.summary.cloudsFrom(a.time, a.hour) : m.summary.cloudsFromTo(a.time, b.time, a.hour, b.hour);
    });
    extra.push(`${m.summary.cloudsIntro}${spans.join(", ")}.`);
  }
  if (s.gaps.length === 1) {
    const a = t(s.gaps[0]!.startUtc);
    const b = t(s.gaps[0]!.endUtc);
    extra.push(m.summary.gap(a.time, b.time, a.hour, b.hour));
  } else if (s.gaps.length > 1) {
    extra.push(m.summary.gaps(s.gaps.map((g) => `${t(g.startUtc).time} → ${t(g.endUtc).time}`).join(", ")));
  }
  return [sentence, ...extra].join(" ");
}
