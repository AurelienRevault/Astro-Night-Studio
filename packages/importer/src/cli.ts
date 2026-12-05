#!/usr/bin/env node
// SPDX-FileCopyrightText: 2026 Aurélien Revault d'Allonnes and contributors
// SPDX-License-Identifier: AGPL-3.0-or-later

/**
 * Developer command line, until the desktop app exists:
 *   pnpm astro night <night folder> [--sample N] [--remeasure] [--no-save]
 *   pnpm astro library [nights folder] [--sample N]        (default: the library folder from the settings)
 *   pnpm astro plan <frames folder>... [--to <nights folder>]
 *   pnpm astro site [list | add <name> <latitude> <longitude> [--elevation m] [--timezone Europe/Paris] [--default]
 *                   | default <name> | night <night folder> <name>]
 *   pnpm astro config [library <nights folder> | lang <en|fr|es>]
 * User settings live in the user's configuration folder (%APPDATA%\astro-night-studio\settings.json on Windows).
 * Common options: --site <latitude>,<longitude> forces a site; --lang en|fr|es sets the language of the
 * night summary (labels stay in English: this is a developer tool).
 */
import { FALLBACK_OBSERVER, parseAngle, siteIdOf, type NightDiagnostic, type Observer } from "@astro-night-studio/core";
import {
  eventLabel,
  formatCoordinates,
  formatDuration,
  formatStars,
  formatTime,
  isLang,
  langFromLocale,
  renderNightSummary,
  siteSourceLabel,
  systemLang,
  type Lang,
} from "@astro-night-studio/i18n";
import { checkLibrary } from "./consistency";
import { analyzeNight, type NightAnalysis } from "./analyze";
import { getMeasurer } from "./measure";
import { planImport } from "./plan";
import { isDirectory, listLibraryNights as listNights } from "./night";
import { loadSettings, saveNightSettings, saveSettings, settingsPath, upsertSite, type Settings } from "./settings";

const VALUE_OPTIONS = ["--sample", "--to", "--site", "--elevation", "--timezone", "--lang"];

function option(args: string[], name: string): string | undefined {
  const i = args.indexOf(name);
  return i >= 0 ? args[i + 1] : undefined;
}

function positional(args: string[]): string[] {
  const out: string[] = [];
  for (let i = 0; i < args.length; i++) {
    if (args[i]!.startsWith("--")) {
      if (VALUE_OPTIONS.includes(args[i]!)) i++;
      continue;
    }
    out.push(args[i]!);
  }
  return out;
}

function progress(done: number, total: number) {
  process.stderr.write(`\r  Measuring frames: ${done} / ${total}   `);
  if (done >= total) process.stderr.write("\n");
}

function chooseLang(args: string[], settings: Settings | null): Lang {
  const asked = option(args, "--lang") ?? settings?.language ?? undefined;
  if (asked && isLang(asked)) return asked;
  return asked ? langFromLocale(asked) : systemLang();
}

function printNight(a: NightAnalysis, lang: Lang) {
  const title = `${a.inventory.objectFolder} — night of ${a.inventory.date}`;
  console.log(`\n${title}\n${"─".repeat(title.length)}`);
  if (a.kind === "empty") return console.log("No FITS frames in this folder.");
  if (a.kind === "vendor-stack-only") {
    return console.log(`No FITS frames: only the instrument's stacked image (${a.file}). No night diagnostic is possible.`);
  }
  const d: NightDiagnostic = a.diagnostic;
  const tz = a.site.observer.timeZone;
  const time = (date: Date) => formatTime(date, tz, lang);
  const dur = (s: number) => formatDuration(s, lang);

  console.log(`${formatStars(d.score.stars5)}  ${d.score.score10.toFixed(1)} / 10`);
  const c = d.score.criteria;
  const show = (label: string, id: keyof typeof c, value: string) =>
    console.log(`  ${label.padEnd(10)} ${c[id].score === null ? "  —" : c[id].score!.toFixed(1).padStart(4)}  (${Math.round(c[id].weight * 100)} %)   ${value}`);
  const or = (v: number | null, f: (v: number) => string) => (v === null ? "not measured" : f(v));
  show("Depth", "depth", `${dur(d.effectiveExposureS)} dark-sky equivalent`);
  show("Sharpness", "sharpness", or(d.medianFwhmArcsec, (v) => `FWHM ${v.toFixed(1)}″`));
  show("Tracking", "tracking", or(d.medianElongation, (v) => `elongation ${v.toFixed(2)}`));
  show("Sensor", "sensor", or(d.medianTempC, (v) => `${v} °C`));
  console.log(`  Field (not scored): ${or(d.commonField, (v) => `${Math.round(v * 100)} % common to the kept frames`)}${d.alignedFraction !== null ? ` (${Math.round(d.alignedFraction * 100)} % aligned)` : ""}`);
  console.log(`Instrument: ${a.identity.instrument?.name}   Object: ${a.identity.objectName ?? "?"}${a.identity.objectId ? ` (${a.identity.objectId})` : ""}`);
  console.log(`Exposure: ${dur(d.totalExposureS)} total, ${dur(d.keptExposureS)} kept, ${dur(d.effectiveExposureS)} dark-sky equivalent`);
  const coords = formatCoordinates(a.site.observer, lang);
  console.log(`Site: ${a.site.name ? `${a.site.name} (${coords})` : coords} — ${siteSourceLabel(a.site.source, lang)}`);
  if (a.site.source === "fallback") console.log("  ⚠ No site saved: Moon and dawn times are approximate. Save one with `pnpm astro site add`.");
  console.log(`Moon ${d.moonIlluminationPct}% illuminated   Sensor: ${d.medianTempC ?? "?"} °C${d.sampled ? `   (measured on ${d.frames.length} frames)` : ""}`);
  console.log(`Measurements: ${a.measuredNow} measured now, ${a.reused} reused from the stored file (${a.nativeMeasure ? "Rust module" : "TypeScript version"})`);
  if (a.savedTo) console.log(`Analysis saved: ${a.savedTo}`);
  console.log(`\n${renderNightSummary(d.summary, lang, tz)}\n`);

  for (const s of d.sessions) {
    console.log(`  Session ${s.name.padEnd(9)} ${String(s.frames).padStart(5)} frames   ${time(s.startUtc)} → ${time(s.endUtc)}   ${dur(s.exposureS)}`);
  }
  if (d.events.length) {
    console.log("\n  Events:");
    for (const e of d.events) {
      const span = e.endUtc ? ` → ${time(e.endUtc)}` : "";
      const moon = e.moonIlluminationPct !== undefined ? ` (${e.moonIlluminationPct}%)` : "";
      console.log(`   • ${time(e.startUtc)}${span}  ${eventLabel(e.kind, lang)}${moon}`);
    }
  }

  // Text curve: one line per 10-minute slot (medians). The stored file keeps every frame.
  console.log("\n  Quality through the night (local time, 10-minute slots):");
  const slotMs = 10 * 60_000;
  const slots = new Map<number, typeof d.frames>();
  for (const f of d.frames) {
    const k = Math.floor(f.timeUtc.getTime() / slotMs);
    slots.set(k, [...(slots.get(k) ?? []), f]);
  }
  const med = (v: number[]) => [...v].sort((x, y) => x - y)[Math.floor(v.length / 2)]!;
  const signed = (v: number) => `${v >= 0 ? "+" : "−"}${Math.abs(Math.round(v))}`;
  for (const [k, fs] of [...slots.entries()].sort((x, y) => x[0] - y[0])) {
    const q = med(fs.map((f) => f.smoothed));
    const bar = "█".repeat(Math.round(q * 2)).padEnd(20, "·");
    const cloudy = fs.filter((f) => f.transparency < 0.6).length;
    console.log(
      `   ${time(new Date(k * slotMs)).padStart(8)}  ${bar} ${q.toFixed(1).padStart(4)}   ` +
        `noise ${med(fs.map((f) => f.noise)).toFixed(1).padStart(4)}  stars ${String(med(fs.map((f) => f.stars))).padStart(4)}  ` +
        `sky ${signed(med(fs.map((f) => f.skyExcessAdu)))}  (${fs.length} frame${fs.length > 1 ? "s" : ""})${cloudy ? `  clouds on ${cloudy}` : ""}`,
    );
  }
  if (a.errors.length) console.log(`\n  ${a.errors.length} unreadable frame(s), e.g. ${a.errors[0]}`);
}

async function siteCommand(args: string[]) {
  const [sub = "list", ...rest] = positional(args);
  let s: Settings = await loadSettings();
  const lang = chooseLang(args, s);
  const find = (name: string) => s.sites.find((x) => x.id === siteIdOf(name) || x.name.toLowerCase() === name.toLowerCase());

  if (sub === "add") {
    const [name, latText, lonText] = rest;
    const lat = latText ? parseAngle(latText) : null;
    const lon = lonText ? parseAngle(lonText) : null;
    if (!name || lat === null || lon === null) {
      throw new Error("Usage: site add <name> <latitude> <longitude>, e.g. site add Home 48.85 2.35 (west: negative longitude)");
    }
    s = upsertSite(
      s,
      {
        id: siteIdOf(name),
        name,
        latitudeDeg: lat,
        longitudeDeg: lon,
        elevationM: Number(option(args, "--elevation") ?? 0),
        timeZone: option(args, "--timezone") ?? FALLBACK_OBSERVER.timeZone,
      },
      args.includes("--default"),
    );
    await saveSettings(s);
    console.log(`Site "${name}" saved (${formatCoordinates({ latitudeDeg: lat, longitudeDeg: lon }, lang)}) in ${settingsPath()}.`);
  } else if (sub === "default") {
    const site = rest[0] ? find(rest[0]) : undefined;
    if (!site) throw new Error(`Unknown site: ${rest[0] ?? "(none)"}. Saved sites: ${s.sites.map((x) => x.name).join(", ") || "none"}.`);
    s = { ...s, defaultSiteId: site.id };
    await saveSettings(s);
    console.log(`"${site.name}" is now the default site.`);
  } else if (sub === "night") {
    const [dir, name] = rest;
    const site = name ? find(name) : undefined;
    if (!dir || !site) throw new Error("Usage: site night <night folder> <site name> (the site must be saved first)");
    await saveNightSettings(dir, { siteId: site.id });
    console.log(`Night ${dir} is now attached to site "${site.name}" (night.json).`);
  }

  console.log(`\nObserving sites (${settingsPath()})`);
  if (s.sites.length === 0) console.log("  No site saved. Example: pnpm astro site add Home 48.85 2.35 --elevation 60");
  for (const x of s.sites) {
    console.log(`  ${x.id === s.defaultSiteId ? "★" : " "} ${x.name.padEnd(20)} ${formatCoordinates(x, lang)}   ${x.elevationM} m   ${x.timeZone}`);
  }
}

async function main() {
  const [command, ...args] = process.argv.slice(2);
  const sample = option(args, "--sample");
  const samplePerSession = sample ? Number(sample) : undefined;
  const flags = { remeasure: args.includes("--remeasure"), save: !args.includes("--no-save") };
  let observer: Observer | undefined;
  const forcedSite = option(args, "--site");
  if (forcedSite) {
    const [lat, lon] = forcedSite.split(/[;,]\s*(?=[+-]?\d)/).map((v) => parseAngle(v));
    if (lat == null || lon == null) throw new Error("--site expects \"latitude,longitude\", e.g. --site 48.85,2.35");
    observer = { latitudeDeg: lat, longitudeDeg: lon, elevationM: 0, timeZone: FALLBACK_OBSERVER.timeZone };
  }
  const engine = getMeasurer();
  if (!engine.native && (command === "night" || command === "library")) {
    console.error(`Warning: measuring with the slower TypeScript version — ${engine.reason}.`);
  }

  if (command === "night") {
    const [dir] = positional(args);
    if (!dir) throw new Error("Give the night folder, e.g. C:\\Astro\\Nights\\M31\\2026-08-09");
    const settings = await loadSettings(dir);
    const a = await analyzeNight(dir, { samplePerSession, observer, settings, onProgress: progress, ...flags });
    printNight(a, chooseLang(args, settings));
    return;
  }

  if (command === "library") {
    const [given] = positional(args);
    const settings = await loadSettings(given);
    const root = given ?? settings.libraryPath;
    if (!root) throw new Error("Give the nights folder, e.g. C:\\Astro\\Nights, or save it with: pnpm astro config library <folder>");
    const lang = chooseLang(args, settings);
    if (!observer && !settings.defaultSiteId) console.error("Warning: no default site saved, using the approximate fallback (pnpm astro site add …).");
    const rows: { name: string; a: NightAnalysis }[] = [];
    for (const dir of await listNights(root)) {
      process.stderr.write(`${dir}\n`);
      const a = await analyzeNight(dir, { samplePerSession, observer, settings, onProgress: progress, ...flags });
      rows.push({ name: `${a.inventory.objectFolder} ${a.inventory.date}`, a });
    }
    console.log("\nNight ranking\n─────────────");
    const score = (a: NightAnalysis) => (a.kind === "raw-frames" ? a.diagnostic.score.score10 : -1);
    for (const { name, a } of rows.sort((x, y) => score(y.a) - score(x.a))) {
      if (a.kind !== "raw-frames") {
        console.log(`  ${name.padEnd(16)}  —            ${a.kind === "empty" ? "no frames" : "instrument stack only"}`);
        continue;
      }
      const d = a.diagnostic;
      console.log(
        `  ${name.padEnd(16)}  ${formatStars(d.score.stars5)} ${d.score.score10.toFixed(1).padStart(4)}   ` +
          `${formatDuration(d.totalExposureS, lang).padStart(11)} (${formatDuration(d.keptExposureS, lang)} kept)   ` +
          renderNightSummary(d.summary, lang, a.site.observer.timeZone),
      );
    }
    const warnings = checkLibrary(rows);
    if (warnings.length) {
      console.log("\nWarnings\n────────");
      for (const w of warnings) {
        if (w.kind === "date-mismatch") console.log(`  ${w.night}: the frames were taken on the night of ${w.framesDate}, not ${w.folderDate}.`);
        else console.log(`  ${w.night}: same frames as ${w.sameAs} (copied folder?).`);
      }
    }
    return;
  }

  if (command === "plan") {
    const sources = positional(args);
    const settings = await loadSettings(option(args, "--to"));
    const to = option(args, "--to") ?? settings.libraryPath;
    if (!to || sources.length === 0) throw new Error("Usage: plan <frames folder>... [--to <nights folder>] (default: the library folder from the settings)");
    const lang = chooseLang(args, settings);
    const tz = settings.sites.find((x) => x.id === settings.defaultSiteId)?.timeZone ?? FALLBACK_OBSERVER.timeZone;
    const plan = await planImport(sources, to, tz);
    console.log("\nImport plan (nothing is moved)\n──────────────────────────────");
    for (const s of plan) {
      console.log(
        `  ${s.source}\n    → ${s.destination}   ${s.frames} frames, ${formatTime(s.startUtc, tz, lang)} → ${formatTime(s.endUtc, tz, lang)}, ${s.instrument ?? "unknown instrument"}`,
      );
    }
    return;
  }

  if (command === "site") {
    await siteCommand(args);
    return;
  }

  if (command === "config") {
    const [sub, value] = positional(args);
    let s = await loadSettings(sub === "library" ? value : undefined);
    if (sub === "library") {
      if (!value || !(await isDirectory(value))) throw new Error(`Not a folder: ${value ?? "(none)"}`);
      s = { ...s, libraryPath: value };
      await saveSettings(s);
    } else if (sub === "lang") {
      if (!value || !isLang(value)) throw new Error("Usage: config lang en|fr|es");
      s = { ...s, language: value };
      await saveSettings(s);
    }
    console.log(`Settings file: ${settingsPath()}`);
    console.log(`  library:  ${s.libraryPath ?? "(not set)"}`);
    console.log(`  language: ${s.language ?? `(system: ${systemLang()})`}`);
    console.log(`  sites:    ${s.sites.map((x) => (x.id === s.defaultSiteId ? `${x.name} (default)` : x.name)).join(", ") || "(none)"}`);
    return;
  }

  console.log("Commands: night <folder> | library [nights folder] | plan <folders>... [--to <nights folder>] | site … | config …");
  console.log("Options: --sample N, --remeasure, --no-save, --site lat,lon, --lang en|fr|es");
}

main().catch((e: unknown) => {
  console.error(`\nError: ${e instanceof Error ? e.message : String(e)}`);
  process.exit(1);
});
