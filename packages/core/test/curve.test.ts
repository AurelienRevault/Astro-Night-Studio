// SPDX-FileCopyrightText: 2026 Aurélien Revault d'Allonnes and contributors
// SPDX-License-Identifier: AGPL-3.0-or-later

import { describe, expect, it } from "vitest";
import { monotoneCurvePath, smoothCurve } from "../src/index";

const MIN = 60_000;
/** One value every 10 s, like Vespera frames. */
function series(fromMin: number, toMin: number, value: (tMin: number) => number) {
  const out: { t: number; v: number }[] = [];
  for (let t = fromMin * MIN; t <= toMin * MIN; t += 10_000) out.push({ t, v: value(t / MIN) });
  return out;
}

describe("F03.3 Quality over the night: curve drawing", () => {
  it("UC03.3.1 turns the plateaus of the median into a gentle slope", () => {
    // a staircase of 0.1 steps every 2 minutes, as the rounded median gives
    const stairs = series(0, 60, (m) => 5 + Math.floor(m / 2) / 10);
    const [curve] = smoothCurve([stairs], { halfWindowMs: 3 * MIN, maxPoints: 200 });
    const steps = curve!.slice(1).map((p, i) => p.v - curve![i]!.v);
    // no jump left: every step is a small fraction of a 0.1 stair, and the curve keeps going up
    expect(Math.max(...steps)).toBeLessThan(0.05);
    expect(steps.filter((d) => d < -1e-9)).toHaveLength(0);
    expect(curve![0]!.v).toBeGreaterThanOrEqual(5);
    expect(curve![curve!.length - 1]!.v).toBeLessThanOrEqual(8);
  });

  it("UC03.3.1 keeps sessions apart and draws at most the asked number of points", () => {
    const a = series(0, 120, () => 8);
    const b = series(180, 300, () => 3);
    const out = smoothCurve([a, b], { halfWindowMs: 3 * MIN, maxPoints: 100 });
    expect(out).toHaveLength(2);
    // values of one session never leak into the other
    expect(out[0]!.every((p) => Math.abs(p.v - 8) < 1e-9)).toBe(true);
    expect(out[1]!.every((p) => Math.abs(p.v - 3) < 1e-9)).toBe(true);
    expect(out[0]!.length + out[1]!.length).toBeLessThanOrEqual(100);
    expect(out[0]![0]!.t).toBe(0);
    expect(out[1]![out[1]!.length - 1]!.t).toBe(300 * MIN);
  });

  it("UC03.3.1 the spline passes through the points and never overshoots them", () => {
    const pts = [
      { x: 0, y: 100 },
      { x: 10, y: 100 },
      { x: 20, y: 0 },
      { x: 30, y: 0 },
      { x: 40, y: 50 },
    ];
    const d = monotoneCurvePath(pts);
    expect(d.startsWith("M0.0,100.0")).toBe(true);
    const nums = [...d.matchAll(/(-?\d+(?:\.\d+)?),(-?\d+(?:\.\d+)?)/g)].map((m) => ({ x: Number(m[1]), y: Number(m[2]) }));
    // every on-curve point is there
    for (const p of pts) expect(nums.some((n) => n.x === p.x && n.y === p.y)).toBe(true);
    // control points stay inside the range of their segment: a flat part stays flat
    expect(nums.every((n) => n.y >= 0 && n.y <= 100)).toBe(true);
    expect(d).toContain("C");
    expect(monotoneCurvePath([{ x: 1, y: 2 }])).toBe("M1.0,2.0");
    expect(monotoneCurvePath([])).toBe("");
  });
});
