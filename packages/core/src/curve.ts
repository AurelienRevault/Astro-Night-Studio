// SPDX-FileCopyrightText: 2026 Aurélien Revault d'Allonnes and contributors
// SPDX-License-Identifier: AGPL-3.0-or-later

/**
 * Drawing of the quality curve (UC03.3.1). The diagnostic smooths the index with a median, which
 * is robust but gives plateaus; the curve shown averages it once more (Gaussian weights, so no
 * value enters or leaves the average at once) over a short window and is
 * drawn as a monotone cubic spline, which goes through its points without overshooting them.
 * Only the drawing changes: verdicts and events still come from the diagnostic.
 */

export interface TimedValue {
  /** Time, in milliseconds. */
  t: number;
  v: number;
}

export interface CurveOptions {
  /** Half width of the average, in milliseconds: the Gaussian's sigma is half of it, values farther than 3 sigma are left out. */
  halfWindowMs: number;
  /** Points drawn for the whole night (all segments), first and last of each segment included. */
  maxPoints: number;
}

/**
 * Gaussian-weighted average of each segment (sessions apart: no value crosses a gap), sampled
 * at regular times from its first to its last value. Segments must be sorted by time.
 */
export function smoothCurve(segments: TimedValue[][], opts: CurveOptions): TimedValue[][] {
  const spans = segments.map((s) => (s.length ? s[s.length - 1]!.t - s[0]!.t : 0));
  const total = spans.reduce((a, b) => a + b, 0);
  return segments
    .filter((s) => s.length > 0)
    .map((seg) => {
      const span = seg[seg.length - 1]!.t - seg[0]!.t;
      if (span <= 0) return [{ t: seg[0]!.t, v: mean(seg.map((p) => p.v)) }];
      const k = Math.max(2, Math.floor((span / Math.max(1, total)) * opts.maxPoints));
      const out: TimedValue[] = [];
      const sigma = Math.max(1, opts.halfWindowMs / 2);
      const reach = 3 * sigma;
      // sliding range over the sorted values: [lo, hi) holds the values within ±3 sigma
      let lo = 0;
      let hi = 0;
      for (let i = 0; i < k; i++) {
        const t = i === k - 1 ? seg[seg.length - 1]!.t : seg[0]!.t + (span * i) / (k - 1);
        while (hi < seg.length && seg[hi]!.t <= t + reach) hi++;
        while (lo < hi && seg[lo]!.t < t - reach) lo++;
        let sum = 0;
        let weights = 0;
        for (let j = lo; j < hi; j++) {
          const z = (seg[j]!.t - t) / sigma;
          const w = Math.exp(-0.5 * z * z);
          sum += w * seg[j]!.v;
          weights += w;
        }
        out.push({ t, v: weights > 0 ? sum / weights : nearest(seg, t) });
      }
      return out;
    });
}

/**
 * SVG path through the points with a monotone cubic spline (Fritsch–Carlson): smooth, and never
 * above or below its points between them, so a flat part stays flat and 0–10 stays 0–10.
 * Points must be sorted by x.
 */
export function monotoneCurvePath(points: { x: number; y: number }[]): string {
  const n = points.length;
  const f = (v: number) => v.toFixed(1);
  if (n === 0) return "";
  const first = points[0]!;
  if (n === 1) return `M${f(first.x)},${f(first.y)}`;
  const d: number[] = [];
  for (let i = 0; i < n - 1; i++) {
    const dx = points[i + 1]!.x - points[i]!.x;
    d.push(dx > 0 ? (points[i + 1]!.y - points[i]!.y) / dx : 0);
  }
  const m: number[] = points.map((_, i) => (i === 0 ? d[0]! : i === n - 1 ? d[n - 2]! : d[i - 1]! * d[i]! <= 0 ? 0 : (d[i - 1]! + d[i]!) / 2));
  for (let i = 0; i < n - 1; i++) {
    if (d[i] === 0) {
      m[i] = 0;
      m[i + 1] = 0;
      continue;
    }
    const a = m[i]! / d[i]!;
    const b = m[i + 1]! / d[i]!;
    const s = a * a + b * b;
    if (s > 9) {
      const tau = 3 / Math.sqrt(s);
      m[i] = tau * a * d[i]!;
      m[i + 1] = tau * b * d[i]!;
    }
  }
  let path = `M${f(first.x)},${f(first.y)}`;
  for (let i = 0; i < n - 1; i++) {
    const p = points[i]!;
    const q = points[i + 1]!;
    const h = (q.x - p.x) / 3;
    path += `C${f(p.x + h)},${f(p.y + m[i]! * h)} ${f(q.x - h)},${f(q.y - m[i + 1]! * h)} ${f(q.x)},${f(q.y)}`;
  }
  return path;
}

function mean(values: number[]): number {
  return values.reduce((a, b) => a + b, 0) / values.length;
}

function nearest(seg: TimedValue[], t: number): number {
  let best = seg[0]!;
  for (const p of seg) if (Math.abs(p.t - t) < Math.abs(best.t - t)) best = p;
  return best.v;
}
