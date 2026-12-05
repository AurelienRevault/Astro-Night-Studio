// SPDX-FileCopyrightText: 2026 Aurélien Revault d'Allonnes and contributors
// SPDX-License-Identifier: AGPL-3.0-or-later

/**
 * Alignment of the frames of a night from the positions of their brightest stars, and the
 * part of the field common to all of them (what is left after stacking and cropping).
 *
 * The transform of a frame maps its pixels onto the reference frame: a rotation about the
 * centre of the frame followed by a shift (no scale change: same instrument all night).
 */

export type Point = [number, number];

export interface FrameTransform {
  /** Rotation, in degrees. */
  rotationDeg: number;
  dx: number;
  dy: number;
  /** Number of stars matched with the reference frame. */
  matches: number;
}

export interface RegistrationInput {
  stars: Point[];
  /** Expected rotation relative to the reference frame, in degrees, if it can be computed. */
  expectedRotationDeg?: number | null;
}

/** Fewer matched stars than this: the frame is considered not aligned. */
export const MIN_MATCHES = 8;
/** Size of the shift-voting cells, in pixels. */
const VOTE_CELL = 8;
/** Search window around the expected rotation, in degrees, and its step. */
const ROTATION_WINDOW = 5;
const ROTATION_STEP = 0.25;
/** Matching distance after the first estimate, in pixels. */
const MATCH_RADIUS = 6;

export function applyTransform(t: FrameTransform, p: Point, width: number, height: number): Point {
  const a = (t.rotationDeg * Math.PI) / 180;
  const cx = width / 2;
  const cy = height / 2;
  const x = p[0] - cx;
  const y = p[1] - cy;
  return [Math.cos(a) * x - Math.sin(a) * y + cx + t.dx, Math.sin(a) * x + Math.cos(a) * y + cy + t.dy];
}

class Votes {
  private readonly cells: Int32Array;
  private readonly touched: number[] = [];
  readonly cols: number;
  readonly rows: number;
  constructor(width: number, height: number) {
    this.cols = Math.ceil((2 * width) / VOTE_CELL) + 1;
    this.rows = Math.ceil((2 * height) / VOTE_CELL) + 1;
    this.cells = new Int32Array(this.cols * this.rows);
  }
  /** Votes for every shift between the two star lists; returns the best cell. */
  best(ref: Point[], moved: Point[], width: number, height: number): { count: number; dx: number; dy: number } {
    let best = { count: 0, dx: 0, dy: 0 };
    for (const a of ref)
      for (const b of moved) {
        const cx = Math.round((a[0] - b[0] + width) / VOTE_CELL);
        const cy = Math.round((a[1] - b[1] + height) / VOTE_CELL);
        if (cx < 0 || cy < 0 || cx >= this.cols || cy >= this.rows) continue;
        const i = cy * this.cols + cx;
        if (this.cells[i] === 0) this.touched.push(i);
        const n = ++this.cells[i]!;
        if (n > best.count) best = { count: n, dx: cx * VOTE_CELL - width, dy: cy * VOTE_CELL - height };
      }
    for (const i of this.touched) this.cells[i] = 0;
    this.touched.length = 0;
    return best;
  }
}

/** Rotation + shift that best maps `from` onto `to` (least squares, matched pairs). */
function fitRigid(from: Point[], to: Point[], width: number, height: number): FrameTransform {
  const cx = width / 2;
  const cy = height / 2;
  const n = from.length;
  let fx = 0, fy = 0, tx = 0, ty = 0;
  for (let i = 0; i < n; i++) {
    fx += from[i]![0] - cx; fy += from[i]![1] - cy;
    tx += to[i]![0] - cx; ty += to[i]![1] - cy;
  }
  fx /= n; fy /= n; tx /= n; ty /= n;
  let sxx = 0, sxy = 0;
  for (let i = 0; i < n; i++) {
    const ax = from[i]![0] - cx - fx, ay = from[i]![1] - cy - fy;
    const bx = to[i]![0] - cx - tx, by = to[i]![1] - cy - ty;
    sxx += ax * bx + ay * by;
    sxy += ax * by - ay * bx;
  }
  const a = Math.atan2(sxy, sxx);
  const dx = tx - (Math.cos(a) * fx - Math.sin(a) * fy);
  const dy = ty - (Math.sin(a) * fx + Math.cos(a) * fy);
  return { rotationDeg: (a * 180) / Math.PI, dx, dy, matches: n };
}

/** Pairs each moved star with the closest reference star within `radius`. */
function match(ref: Point[], stars: Point[], t: FrameTransform, width: number, height: number, radius: number): [Point[], Point[]] {
  const from: Point[] = [];
  const to: Point[] = [];
  const used = new Set<number>();
  for (const s of stars) {
    const p = applyTransform(t, s, width, height);
    let best = -1;
    let bestD = radius;
    ref.forEach((r, i) => {
      const d = Math.hypot(r[0] - p[0], r[1] - p[1]);
      if (d < bestD && !used.has(i)) { bestD = d; best = i; }
    });
    if (best >= 0) {
      used.add(best);
      from.push(s);
      to.push(ref[best]!);
    }
  }
  return [from, to];
}

/** Aligns one frame on the reference stars, searching rotations from `lo` to `hi`. */
export function alignFrame(ref: Point[], stars: Point[], width: number, height: number, lo: number, hi: number, step = ROTATION_STEP, votes = new Votes(width, height)): FrameTransform | null {
  if (ref.length < MIN_MATCHES || stars.length < MIN_MATCHES) return null;
  let best = { count: 0, rotationDeg: 0, dx: 0, dy: 0 };
  for (let r = lo; r <= hi + 1e-9; r += step) {
    const t: FrameTransform = { rotationDeg: r, dx: 0, dy: 0, matches: 0 };
    const moved = stars.map((s) => applyTransform(t, s, width, height));
    const v = votes.best(ref, moved, width, height);
    if (v.count > best.count) best = { count: v.count, rotationDeg: r, dx: v.dx, dy: v.dy };
  }
  if (best.count < MIN_MATCHES / 2) return null;
  let t: FrameTransform = { ...best, matches: 0 };
  for (const radius of [2 * VOTE_CELL, MATCH_RADIUS, MATCH_RADIUS]) {
    const [from, to] = match(ref, stars, t, width, height, radius);
    if (from.length < MIN_MATCHES) return null;
    t = fitRigid(from, to, width, height);
  }
  return t;
}

/**
 * Aligns every frame on the reference frame `refIndex`. The rotation is searched around the
 * expected value when there is one, otherwise around the rotation of the previous aligned
 * frame (frames in time order); as a last resort over the full circle.
 */
export function registerFrames(frames: RegistrationInput[], refIndex: number, width: number, height: number): (FrameTransform | null)[] {
  const out: (FrameTransform | null)[] = frames.map(() => null);
  const ref = frames[refIndex]?.stars ?? [];
  if (ref.length < MIN_MATCHES) return out;
  out[refIndex] = { rotationDeg: 0, dx: 0, dy: 0, matches: ref.length };
  const votes = new Votes(width, height);
  const walk = (from: number, to: number, stepIndex: number) => {
    let previous = 0;
    for (let i = from; i !== to; i += stepIndex) {
      const f = frames[i]!;
      const centre = f.expectedRotationDeg ?? previous;
      let t = alignFrame(ref, f.stars, width, height, centre - ROTATION_WINDOW, centre + ROTATION_WINDOW, ROTATION_STEP, votes);
      if (!t) t = alignFrame(ref, f.stars, width, height, -180, 179, 1, votes);
      out[i] = t;
      if (t) previous = t.rotationDeg;
    }
  };
  walk(refIndex + 1, frames.length, 1);
  walk(refIndex - 1, -1, -1);
  return out;
}

/** Area of a polygon (shoelace formula). */
function area(poly: Point[]): number {
  let s = 0;
  for (let i = 0; i < poly.length; i++) {
    const a = poly[i]!;
    const b = poly[(i + 1) % poly.length]!;
    s += a[0] * b[1] - b[0] * a[1];
  }
  return Math.abs(s) / 2;
}

/** Clips `poly` by the convex polygon `clip` (Sutherland–Hodgman). */
function clipPolygon(poly: Point[], clip: Point[]): Point[] {
  // orientation of the clip polygon, so that "inside" is on the correct side of each edge
  let signed = 0;
  for (let i = 0; i < clip.length; i++) {
    const a = clip[i]!, b = clip[(i + 1) % clip.length]!;
    signed += a[0] * b[1] - b[0] * a[1];
  }
  const orient = signed >= 0 ? 1 : -1;
  let out = poly;
  for (let i = 0; i < clip.length && out.length; i++) {
    const a = clip[i]!;
    const b = clip[(i + 1) % clip.length]!;
    const side = (p: Point) => orient * ((b[0] - a[0]) * (p[1] - a[1]) - (b[1] - a[1]) * (p[0] - a[0]));
    const input = out;
    out = [];
    for (let j = 0; j < input.length; j++) {
      const p = input[j]!;
      const q = input[(j + 1) % input.length]!;
      const sp = side(p);
      const sq = side(q);
      if (sp >= 0) out.push(p);
      if (sp >= 0 !== sq >= 0) {
        const k = sp / (sp - sq);
        out.push([p[0] + k * (q[0] - p[0]), p[1] + k * (q[1] - p[1])]);
      }
    }
  }
  return out;
}

/**
 * Part of the reference frame covered by every given frame, from 0 to 1: the field left after
 * stacking these frames and cropping to their common area.
 */
export function commonField(transforms: FrameTransform[], width: number, height: number): number {
  const rect: Point[] = [[0, 0], [width, 0], [width, height], [0, height]];
  let poly = rect;
  for (const t of transforms) {
    poly = clipPolygon(poly, rect.map((p) => applyTransform(t, p, width, height)));
    if (poly.length < 3) return 0;
  }
  return area(poly) / (width * height);
}
