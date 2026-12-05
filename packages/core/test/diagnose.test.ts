// SPDX-FileCopyrightText: 2026 Aurélien Revault d'Allonnes and contributors
// SPDX-License-Identifier: AGPL-3.0-or-later

import { describe, expect, it } from "vitest";
import { vespera2 } from "@astro-night-studio/instruments";
import { FALLBACK_OBSERVER, cloudIntervals, diagnoseNight, scoreNight, noiseIndex, type FrameQuality, type FrameRecord } from "../src/index";

const q = vespera2.quality;

/** Synthetic night: one 10 s frame every 12 s from 22:00 UTC on 9 August 2026. */
function night(n: number, f: (i: number) => { noise: number; stars: number; sky?: number }, session = "lights"): FrameRecord[] {
  const t0 = Date.UTC(2026, 7, 9, 22, 0, 0);
  return Array.from({ length: n }, (_, i) => {
    const m = f(i);
    return { file: `${session}/img-${i}.fits`, session, timeUtc: new Date(t0 + i * 12_000), exposureS: 10, tempC: 18, skyAdu: m.sky ?? 224, noise: m.noise, stars: m.stars, fwhmPx: NaN, elongation: NaN, starPositions: [] };
  });
}

describe("noise index", () => {
  it("is 10 under a dark sky and 5 when the noise doubles", () => {
    expect(noiseIndex(q.noiseRef, q)).toBe(10);
    expect(noiseIndex(2 * q.noiseRef, q)).toBeCloseTo(5);
    expect(noiseIndex(4 * q.noiseRef, q)).toBe(0);
  });
});

describe("night diagnostic", () => {
  it("scores a long dark night very well", () => {
    const d = diagnoseNight(night(1000, () => ({ noise: 7, stars: 1900 })), q, FALLBACK_OBSERVER);
    expect(d.score.score10).toBeGreaterThanOrEqual(9);
    expect(d.summary.runs.map((r) => r.verdict)).toEqual(["good"]);
    expect(d.keptExposureS).toBe(10_000);
  });

  it("detects clouds: stars drop far more than the noise explains", () => {
    const frames = night(300, (i) => (i >= 150 && i < 200 ? { noise: 9, stars: 400 } : { noise: 7, stars: 1900 }));
    const d = diagnoseNight(frames, q, FALLBACK_OBSERVER);
    expect(d.events.filter((e) => e.kind === "clouds")).toHaveLength(1);
    expect(d.frames[160]!.verdict).toBe("poor");
    expect(d.keptExposureS).toBe(2500);
    expect(d.summary.runs.some((r) => r.cause === "clouds")).toBe(true);
  });

  it("does not mistake a brighter sky for clouds", () => {
    // noise rises steadily and stars drop exactly as predicted by the noise
    const frames = night(300, (i) => {
      const noise = 7 + (i / 300) * 7;
      return { noise, stars: 1900 * Math.pow(noise / 7, -q.starsNoiseExponent) };
    });
    const d = diagnoseNight(frames, q, FALLBACK_OBSERVER);
    expect(d.events.some((e) => e.kind === "clouds")).toBe(false);
    expect(d.frames[299]!.verdict).toBe("fair");
  });

  it("detects a gap between two sessions", () => {
    const a = night(100, () => ({ noise: 7, stars: 1900 }));
    const b = night(100, () => ({ noise: 7, stars: 1900 }), "lights_2").map((f) => ({ ...f, timeUtc: new Date(f.timeUtc.getTime() + 3_600_000) }));
    const d = diagnoseNight([...a, ...b], q, FALLBACK_OBSERVER);
    expect(d.sessions.map((s) => s.name)).toEqual(["lights", "lights_2"]);
    const gaps = d.events.filter((e) => e.kind === "gap");
    expect(gaps).toHaveLength(1);
    expect(gaps[0]!.resumedSession).toBe("lights_2");
    expect(d.summary.gaps).toHaveLength(1);
  });

  it("extends the quality of a sample to every frame of the night", () => {
    const all = night(1000, () => ({ noise: 7, stars: 1900 }));
    const sample = all.filter((_, i) => i % 100 === 0);
    const d = diagnoseNight(sample, q, FALLBACK_OBSERVER, { allFrames: all });
    expect(d.sampled).toBe(true);
    expect(d.totalExposureS).toBe(10_000);
  });
});

describe("cloudIntervals", () => {
  const t0 = Date.parse("2026-08-05T00:00:00Z");
  const frame = (i: number, transparency: number) => ({ timeUtc: new Date(t0 + i * 10_000), transparency }) as FrameQuality;
  it("drops isolated cloudy frames and merges close runs", () => {
    const tr = Array.from({ length: 200 }, (_, i) => (i === 20 || (i >= 100 && i < 110) || (i >= 115 && i < 140) ? 0.3 : 1));
    const events = cloudIntervals(tr.map((v, i) => frame(i, v)), 0.6);
    expect(events).toHaveLength(1);
    expect(events[0]!.startUtc.getTime()).toBe(t0 + 100 * 10_000);
    expect(events[0]!.endUtc!.getTime()).toBe(t0 + 139 * 10_000);
  });
});

describe("night score", () => {
  it("weighs the criteria and shares the weight of the unmeasured ones", () => {
    const full = scoreNight({ effectiveExposureS: 3 * 3600, fwhmArcsec: 5.5, elongation: 0.15, medianTempC: 18 }, q);
    expect(full.score10).toBe(10);
    const half = scoreNight({ effectiveExposureS: 0.75 * 3600, fwhmArcsec: 7, elongation: 0.25, medianTempC: 20 }, q);
    // depth 5 (√0.25), sharpness 5, tracking 5, sensor 10
    expect(half.score10).toBe(5.3);
    const partial = scoreNight({ effectiveExposureS: 3 * 3600, fwhmArcsec: null, elongation: null, medianTempC: null }, q);
    expect(partial.score10).toBe(10);
    expect(partial.criteria.depth.weight).toBe(1);
    expect(partial.criteria.sharpness.score).toBeNull();
  });
});
