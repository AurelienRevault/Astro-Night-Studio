// SPDX-FileCopyrightText: 2026 Aurélien Revault d'Allonnes and contributors
// SPDX-License-Identifier: AGPL-3.0-or-later

import type { QualityReference } from "@astro-night-studio/instruments";
import { commonField, MIN_MATCHES, registerFrames } from "./registration";
import { moonAltitudeDeg, moonIlluminationPct, moonRiseSet, parallacticAngleDeg, sunAltitudeCrossing, sunAltitudeDeg } from "./sky";
import type {
  DegradationCause,
  FrameQuality,
  FrameRecord,
  NightDiagnostic,
  NightEvent,
  NightScore,
  ScoreCriterion,
  ScoreCriterionId,
  NightSummary,
  Observer,
  QualityRun,
  SessionSummary,
  Verdict,
} from "./types";

/** A frame known from its header only (every frame of the night, measured or not). */
export interface FrameHeaderInfo {
  file: string;
  session: string;
  timeUtc: Date;
  exposureS: number;
}

export interface DiagnoseOptions {
  /** Every frame of the night, when only some of them were measured. */
  allFrames?: FrameHeaderInfo[];
  /** Transparency below which a frame is considered under clouds. */
  cloudThreshold?: number;
  /** Pixel scale of the instrument, in arcseconds per pixel (for the FWHM in arcseconds). */
  pixelScaleArcsec?: number;
  /** Frame size in pixels (for the common field). */
  frameSize?: { width: number; height: number };
  /** Sky position of the target, to predict the field rotation of an alt-azimuth mount. */
  target?: { raDeg: number; decDeg: number } | null;
}

/** Weights of the night score criteria (sum 1). Same for every instrument. */
export const SCORE_WEIGHTS: Record<ScoreCriterionId, number> = {
  depth: 0.6,
  sharpness: 0.25,
  tracking: 0.1,
  sensor: 0.05,
};

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));

function median(values: number[]): number {
  if (values.length === 0) return NaN;
  const s = [...values].sort((a, b) => a - b);
  const mid = Math.floor(s.length / 2);
  return s.length % 2 ? s[mid]! : (s[mid - 1]! + s[mid]!) / 2;
}

function percentile(values: number[], p: number): number {
  if (values.length === 0) return NaN;
  const s = [...values].sort((a, b) => a - b);
  return s[Math.min(s.length - 1, Math.floor(p * s.length))]!;
}

export function verdictOf(index: number): Verdict {
  if (index >= 7) return "good";
  if (index >= 4) return "fair";
  return "poor";
}

/** Noise index: 10 under a dark sky, 5 when the noise doubles, 0 when it quadruples. */
export function noiseIndex(noise: number, q: QualityReference): number {
  return clamp(10 * (1 - Math.log2(noise / q.noiseRef) / 2), 0, 10);
}

/** Finds gaps: an interval clearly longer than the usual cadence. */
function findGaps(frames: FrameHeaderInfo[]): NightEvent[] {
  if (frames.length < 3) return [];
  const sorted = [...frames].sort((a, b) => a.timeUtc.getTime() - b.timeUtc.getTime());
  const steps = sorted.slice(1).map((f, i) => (f.timeUtc.getTime() - sorted[i]!.timeUtc.getTime()) / 1000);
  const cadence = median(steps);
  const limit = Math.max(300, 10 * cadence);
  const gaps: NightEvent[] = [];
  steps.forEach((s, i) => {
    if (s > limit) {
      const before = sorted[i]!;
      const after = sorted[i + 1]!;
      gaps.push({
        kind: "gap",
        startUtc: new Date(before.timeUtc.getTime() + before.exposureS * 1000),
        endUtc: after.timeUtc,
        resumedSession: before.session !== after.session ? after.session : undefined,
      });
    }
  });
  return gaps;
}

function summarizeSessions(frames: FrameHeaderInfo[]): SessionSummary[] {
  const by = new Map<string, FrameHeaderInfo[]>();
  for (const f of frames) by.set(f.session, [...(by.get(f.session) ?? []), f]);
  return [...by.entries()]
    .map(([name, fs]) => {
      const t = fs.map((f) => f.timeUtc.getTime());
      const last = fs.reduce((a, b) => (a.timeUtc > b.timeUtc ? a : b));
      return {
        name,
        frames: fs.length,
        startUtc: new Date(Math.min(...t)),
        endUtc: new Date(last.timeUtc.getTime() + last.exposureS * 1000),
        exposureS: fs.reduce((s, f) => s + f.exposureS, 0),
      };
    })
    .sort((a, b) => a.startUtc.getTime() - b.startUtc.getTime());
}

/** Smoothing: median of the indices within ±5 min, never across a gap. */
function smooth(frames: FrameQuality[], gaps: NightEvent[], halfWindowS = 300): number[] {
  const segment = (t: Date) => gaps.filter((g) => g.startUtc <= t).length;
  return frames.map((f) => {
    const seg = segment(f.timeUtc);
    const near = frames.filter(
      (g) => Math.abs(g.timeUtc.getTime() - f.timeUtc.getTime()) <= halfWindowS * 1000 && segment(g.timeUtc) === seg,
    );
    return median(near.map((g) => g.index));
  });
}

function nightEvents(frames: FrameQuality[], from: Date, to: Date, observer: Observer, illumination: number, cloudThreshold: number): NightEvent[] {
  const events: NightEvent[] = [];
  const rise = moonRiseSet("rise", from, to, observer);
  if (rise) events.push({ kind: "moonrise", startUtc: rise, moonIlluminationPct: Math.round(illumination) });
  const set = moonRiseSet("set", from, to, observer);
  if (set) events.push({ kind: "moonset", startUtc: set, moonIlluminationPct: Math.round(illumination) });
  const dusk = sunAltitudeCrossing(-18, -1, from, to, observer);
  if (dusk) events.push({ kind: "astronomical-dusk", startUtc: dusk });
  const dawn = sunAltitudeCrossing(-18, +1, from, to, observer);
  if (dawn) events.push({ kind: "astronomical-dawn", startUtc: dawn });

  events.push(...cloudIntervals(frames, cloudThreshold));
  return events;
}

/** A cloud interval must hold at least this many frames, so that one odd frame is not reported. */
const MIN_CLOUD_FRAMES = 3;
/** Cloud intervals closer than this are reported as one, in seconds. */
const CLOUD_MERGE_GAP_S = 600;

/**
 * Clouds: runs of consecutive frames with low transparency. Runs separated by a short clear
 * spell are merged, then runs that are too short to be meaningful are dropped.
 */
export function cloudIntervals(frames: FrameQuality[], cloudThreshold: number): NightEvent[] {
  const runs: { start: FrameQuality; end: FrameQuality; count: number }[] = [];
  let current: { start: FrameQuality; end: FrameQuality; count: number } | null = null;
  for (const f of frames) {
    if (f.transparency < cloudThreshold) {
      if (current) {
        current.end = f;
        current.count++;
      } else current = { start: f, end: f, count: 1 };
    } else if (current) {
      runs.push(current);
      current = null;
    }
  }
  if (current) runs.push(current);

  const merged: typeof runs = [];
  for (const run of runs) {
    const prev = merged[merged.length - 1];
    if (prev && (run.start.timeUtc.getTime() - prev.end.timeUtc.getTime()) / 1000 <= CLOUD_MERGE_GAP_S) {
      prev.end = run.end;
      prev.count += run.count;
    } else merged.push({ ...run });
  }
  return merged
    .filter((r) => r.count >= MIN_CLOUD_FRAMES)
    .map((r) => ({ kind: "clouds" as const, startUtc: r.start.timeUtc, endUtc: r.end.timeUtc }));
}

/** Linear score: 10 at `good` or better, 0 at `poor` or worse (works in both directions). */
function linearScore(value: number, good: number, poor: number): number {
  return 10 * clamp((value - poor) / (good - poor), 0, 1);
}

interface ScoreInputs {
  effectiveExposureS: number;
  fwhmArcsec: number | null;
  elongation: number | null;
  medianTempC: number | null;
}

/**
 * Night score from objective measurements of what the stacked image will be like: depth
 * (noise of the stack), sharpness, star roundness and sensor temperature.
 * Criteria that could not be measured are left out and their weight shared by the others.
 */
export function scoreNight(m: ScoreInputs, q: QualityReference): NightScore {
  const hours = m.effectiveExposureS / 3600;
  const raw: Record<ScoreCriterionId, { value: number | null; score: number | null }> = {
    // the signal-to-noise ratio of the stack grows as the square root of the exposure time
    depth: { value: hours, score: 10 * Math.sqrt(clamp(hours / q.targetUsefulHours, 0, 1)) },
    sharpness: { value: m.fwhmArcsec, score: m.fwhmArcsec === null ? null : linearScore(m.fwhmArcsec, q.fwhmGoodArcsec, q.fwhmPoorArcsec) },
    tracking: { value: m.elongation, score: m.elongation === null ? null : linearScore(m.elongation, q.elongationGood, q.elongationPoor) },
    sensor: {
      value: m.medianTempC,
      score: m.medianTempC === null ? null : clamp(10 - Math.max(0, m.medianTempC - q.sensorTempOk) * q.sensorTempPenaltyPerDegree, 0, 10),
    },
  };
  const ids = Object.keys(SCORE_WEIGHTS) as ScoreCriterionId[];
  const measuredWeight = ids.reduce((s, id) => s + (raw[id].score === null ? 0 : SCORE_WEIGHTS[id]), 0);
  const round = (v: number | null, d = 1) => (v === null ? null : Math.round(v * 10 ** d) / 10 ** d);
  const criteria = {} as Record<ScoreCriterionId, ScoreCriterion>;
  let score10 = 0;
  for (const id of ids) {
    const weight = raw[id].score === null || measuredWeight === 0 ? 0 : SCORE_WEIGHTS[id] / measuredWeight;
    score10 += (raw[id].score ?? 0) * weight;
    criteria[id] = { value: round(raw[id].value, id === "depth" || id === "tracking" ? 2 : 1), score: round(raw[id].score), weight: round(weight, 3)! };
  }
  // nothing to stack: the other criteria do not matter
  if (m.effectiveExposureS <= 0) score10 = 0;
  score10 = Math.round(score10 * 10) / 10;
  return { score10, stars5: Math.round(score10) / 2, criteria };
}

/** Frames of the night aligned on the best one; returns the alignment of each frame. */
function alignNight(frames: FrameRecord[], quality: FrameQuality[], observer: Observer, opts: DiagnoseOptions) {
  const size = opts.frameSize;
  if (!size || frames.every((f) => f.starPositions.length < MIN_MATCHES)) return null;
  let refIndex = 0;
  quality.forEach((f, i) => {
    if (f.weight > quality[refIndex]!.weight) refIndex = i;
  });
  const target = opts.target;
  const pa = (t: Date) => (target ? parallacticAngleDeg(t, observer, target.raDeg, target.decDeg) : null);
  const refPa = pa(frames[refIndex]!.timeUtc);
  const inputs = frames.map((f) => {
    const p = pa(f.timeUtc);
    let expected = p === null || refPa === null ? null : p - refPa;
    if (expected !== null) expected = ((expected + 540) % 360) - 180;
    return { stars: f.starPositions, expectedRotationDeg: expected };
  });
  return registerFrames(inputs, refIndex, size.width, size.height);
}

/** Shortest stretch reported in the summary, in seconds. */
const MIN_RUN_S = 300;

const RANK: Record<Verdict, number> = { good: 2, fair: 1, poor: 0 };

/** Explains a drop in quality around `t` by the most telling event or measurement. */
function causeOf(t: Date, events: NightEvent[], before: FrameQuality[], after: FrameQuality[], illumination: number): DegradationCause | null {
  const near = (e: NightEvent, minBefore: number, minAfter: number) =>
    e.startUtc.getTime() >= t.getTime() - minBefore * 60_000 && e.startUtc.getTime() <= t.getTime() + minAfter * 60_000;
  if (events.some((e) => e.kind === "clouds" && near(e, 20, 20))) return "clouds";
  if (events.some((e) => e.kind === "moonrise" && near(e, 90, 15))) return "moonrise";
  const sunAfter = median(after.map((f) => f.sunAltDeg));
  if (events.some((e) => e.kind === "astronomical-dawn" && near(e, 60, 30)) || sunAfter > -19) return "dawn";
  const moonBefore = median(before.map((f) => f.moonAltDeg));
  const moonAfter = median(after.map((f) => f.moonAltDeg));
  if (illumination >= 25 && moonAfter > 5 && moonAfter > moonBefore + 3) return "moon-climbing";
  const skyBefore = median(before.map((f) => f.skyExcessAdu));
  const skyAfter = median(after.map((f) => f.skyExcessAdu));
  if (skyAfter > skyBefore + 30) return "sky-brightening";
  return null;
}

/** Why a night starts below "good": a bright Moon already up, or twilight. */
function startCause(frames: FrameQuality[], illumination: number): DegradationCause | null {
  if (illumination >= 50 && median(frames.map((f) => f.moonAltDeg)) > 10) return "bright-moon";
  if (median(frames.map((f) => f.sunAltDeg)) > -19) return "dawn";
  return null;
}

/** Language-neutral reading of the curve: stretches with a constant verdict, clouds and gaps. */
function summarize(frames: FrameQuality[], events: NightEvent[], illumination: number): NightSummary {
  const groups: { verdict: Verdict; frames: FrameQuality[] }[] = [];
  for (const f of frames) {
    const v = verdictOf(f.smoothed);
    const lastGroup = groups[groups.length - 1];
    if (lastGroup && lastGroup.verdict === v) lastGroup.frames.push(f);
    else groups.push({ verdict: v, frames: [f] });
  }
  // Stretches shorter than a few minutes are measurement noise: each is absorbed by its
  // neighbours, shortest first, until every stretch lasts at least MIN_RUN_S.
  const span = (g: { frames: FrameQuality[] }) => (g.frames[g.frames.length - 1]!.timeUtc.getTime() - g.frames[0]!.timeUtc.getTime()) / 1000;
  for (;;) {
    let shortest = -1;
    groups.forEach((g, i) => {
      if (groups.length > 1 && span(g) < MIN_RUN_S && (shortest < 0 || span(g) < span(groups[shortest]!))) shortest = i;
    });
    if (shortest < 0) break;
    const prev = groups[shortest - 1];
    const next = groups[shortest + 1];
    // merged into the longer neighbour; if both neighbours agree, the three become one
    const into = !prev ? next! : !next ? prev : span(prev) >= span(next) ? prev : next;
    if (into === prev) prev.frames.push(...groups[shortest]!.frames);
    else next!.frames.unshift(...groups[shortest]!.frames);
    groups.splice(shortest, 1);
    for (let i = 1; i < groups.length; i++) {
      if (groups[i]!.verdict === groups[i - 1]!.verdict) {
        groups[i - 1]!.frames.push(...groups[i]!.frames);
        groups.splice(i, 1);
        i--;
      }
    }
  }
  const seen = new Set<DegradationCause>();
  const runs: QualityRun[] = groups.map((g, i) => {
    const prev = groups[i - 1];
    const worse = prev !== undefined && RANK[g.verdict] < RANK[prev.verdict];
    const found = worse
      ? causeOf(g.frames[0]!.timeUtc, events, prev.frames, g.frames, illumination)
      : i === 0 && g.verdict !== "good"
        ? startCause(g.frames, illumination)
        : null;
    // the same cause is reported only once
    const cause = found && !seen.has(found) ? found : null;
    if (found) seen.add(found);
    return { verdict: g.verdict, startUtc: g.frames[0]!.timeUtc, endUtc: g.frames[g.frames.length - 1]!.timeUtc, cause };
  });
  const lastFrame = frames[frames.length - 1]?.timeUtc.getTime() ?? 0;
  return {
    runs,
    clouds: events
      .filter((e) => e.kind === "clouds")
      .map((c) => ({ startUtc: c.startUtc, endUtc: c.endUtc ?? c.startUtc, untilEnd: (c.endUtc?.getTime() ?? 0) >= lastFrame })),
    gaps: events.filter((e) => e.kind === "gap").map((g) => ({ startUtc: g.startUtc, endUtc: g.endUtc ?? g.startUtc })),
    moonIlluminationPct: Math.round(illumination),
  };
}

/**
 * Diagnostic of a night from its measured frames.
 * Pure function: no file access, no user-facing text.
 */
export function diagnoseNight(measured: FrameRecord[], q: QualityReference, observer: Observer, opts: DiagnoseOptions = {}): NightDiagnostic {
  const cloudThreshold = opts.cloudThreshold ?? 0.6;
  const frames = [...measured].sort((a, b) => a.timeUtc.getTime() - b.timeUtc.getTime());
  const all = (opts.allFrames ?? frames).slice().sort((a, b) => a.timeUtc.getTime() - b.timeUtc.getTime());

  // Transparency: star count normalized by the noise, compared to the best frames of the night.
  const normStars = frames.map((f) => f.stars * Math.pow(f.noise / q.noiseRef, q.starsNoiseExponent));
  const ref = frames.length >= 5 ? percentile(normStars, 0.9) : Math.max(...normStars, 1);

  const quality: FrameQuality[] = frames.map((f, i) => {
    const transparency = clamp(normStars[i]! / ref, 0, 1.2);
    const index = noiseIndex(f.noise, q) * clamp(transparency / 0.85, 0, 1);
    const cloudy = transparency < cloudThreshold;
    return {
      file: f.file,
      session: f.session,
      timeUtc: f.timeUtc,
      index: Math.round(index * 10) / 10,
      smoothed: index,
      skyExcessAdu: f.skyAdu - q.skyDarkRawAdu,
      noise: f.noise,
      stars: f.stars,
      transparency: Math.round(transparency * 100) / 100,
      weight: Math.pow(q.noiseRef / f.noise, 2) * Math.pow(clamp(transparency, 0, 1), 2),
      fwhmArcsec: Number.isFinite(f.fwhmPx) && opts.pixelScaleArcsec ? Math.round(f.fwhmPx * opts.pixelScaleArcsec * 100) / 100 : null,
      elongation: Number.isFinite(f.elongation) ? Math.round(f.elongation * 1000) / 1000 : null,
      alignment: null,
      moonAltDeg: moonAltitudeDeg(f.timeUtc, observer),
      sunAltDeg: sunAltitudeDeg(f.timeUtc, observer),
      verdict: cloudy ? "poor" : verdictOf(index),
    };
  });

  const gaps = findGaps(all);
  smooth(quality, gaps).forEach((s, i) => (quality[i]!.smoothed = Math.round(s * 10) / 10));

  // Every frame of the night takes the quality of the closest measured frame in time.
  const nearest = (t: Date) =>
    quality.reduce((best, f) => (Math.abs(f.timeUtc.getTime() - t.getTime()) < Math.abs(best.timeUtc.getTime() - t.getTime()) ? f : best));
  let totalExposureS = 0;
  let keptExposureS = 0;
  let effectiveExposureS = 0;
  for (const f of all) {
    totalExposureS += f.exposureS;
    if (quality.length === 0) continue;
    const n = nearest(f.timeUtc);
    // only the kept frames go into the stack, so only they give depth
    if (n.verdict !== "poor") {
      keptExposureS += f.exposureS;
      effectiveExposureS += f.exposureS * n.weight;
    }
  }

  const first = all[0]?.timeUtc ?? new Date();
  const lastFrame = all[all.length - 1];
  const end = lastFrame ? new Date(lastFrame.timeUtc.getTime() + lastFrame.exposureS * 1000) : first;
  const mid = new Date((first.getTime() + end.getTime()) / 2);
  const illumination = moonIlluminationPct(mid);
  const window = { from: new Date(first.getTime() - 90 * 60_000), to: new Date(end.getTime() + 30 * 60_000) };
  const events = [...nightEvents(quality, window.from, window.to, observer, illumination, cloudThreshold), ...gaps].sort(
    (a, b) => a.startUtc.getTime() - b.startUtc.getTime(),
  );

  const temps = frames.map((f) => f.tempC).filter((t): t is number => t !== null);
  const medianTempC = temps.length ? median(temps) : null;

  // Image criteria, on the frames that will be stacked.
  const transforms = alignNight(frames, quality, observer, opts);
  transforms?.forEach((t, i) => {
    quality[i]!.alignment = t ? { rotationDeg: Math.round(t.rotationDeg * 100) / 100, dx: Math.round(t.dx), dy: Math.round(t.dy) } : null;
  });
  const keptIdx = quality.map((f, i) => (f.verdict !== "poor" ? i : -1)).filter((i) => i >= 0);
  const kept = keptIdx.map((i) => quality[i]!);
  const fwhms = kept.map((f) => f.fwhmArcsec).filter((v): v is number => v !== null);
  const elongations = kept.map((f) => f.elongation).filter((v): v is number => v !== null);
  const medianFwhmArcsec = fwhms.length ? Math.round(median(fwhms) * 100) / 100 : null;
  const medianElongation = elongations.length ? Math.round(median(elongations) * 1000) / 1000 : null;
  let field: number | null = null;
  let alignedFraction: number | null = null;
  if (transforms && opts.frameSize && keptIdx.length) {
    const aligned = keptIdx.map((i) => transforms[i]).filter((t): t is NonNullable<typeof t> => t != null);
    alignedFraction = Math.round((aligned.length / keptIdx.length) * 1000) / 1000;
    // the common field is only meaningful if most kept frames could be aligned
    if (alignedFraction >= 0.5) field = Math.round(commonField(aligned, opts.frameSize.width, opts.frameSize.height) * 1000) / 1000;
  }

  return {
    frames: quality,
    sessions: summarizeSessions(all),
    events,
    score: scoreNight({ effectiveExposureS, fwhmArcsec: medianFwhmArcsec, elongation: medianElongation, medianTempC }, q),
    totalExposureS,
    keptExposureS,
    effectiveExposureS: Math.round(effectiveExposureS),
    moonIlluminationPct: Math.round(illumination),
    medianTempC,
    medianFwhmArcsec,
    medianElongation,
    commonField: field,
    alignedFraction,
    summary: summarize(quality, events, illumination),
    sampled: frames.length < all.length,
  };
}
