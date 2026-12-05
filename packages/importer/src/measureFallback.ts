// SPDX-FileCopyrightText: 2026 Aurélien Revault d'Allonnes and contributors
// SPDX-License-Identifier: AGPL-3.0-or-later

/**
 * TypeScript version of the measurements of the Rust module `@astro-night-studio/imaging`, used only
 * when the native module is not built on the machine. Same method, same results,
 * about 20 times slower.
 */
import { readFile } from "node:fs/promises";
import type { FrameMeasure, MeasureOptions } from "@astro-night-studio/imaging";

const BLOCK = 2880;

function readFits(bytes: Buffer): { w: number; h: number; data: Float32Array } {
  const header: Record<string, string> = {};
  let pos = 0;
  for (;;) {
    const card = bytes.toString("ascii", pos, pos + 80);
    pos += 80;
    const key = card.slice(0, 8).trim();
    if (key === "END") break;
    if (card.slice(8, 10) === "= ") header[key] = card.slice(10).split("/")[0]!.trim();
    if (pos > bytes.length) throw new Error("incomplete FITS header");
  }
  const start = Math.ceil(pos / BLOCK) * BLOCK;
  const bitpix = Number(header["BITPIX"]);
  const w = Number(header["NAXIS1"]);
  const h = Number(header["NAXIS2"]);
  const bzero = Number(header["BZERO"] ?? 0);
  const bscale = Number(header["BSCALE"] ?? 1);
  if (Number(header["NAXIS"]) !== 2) throw new Error("only 2-axis raw frames are supported");
  const n = w * h;
  const data = new Float32Array(n);
  if (bitpix === 16) for (let i = 0; i < n; i++) data[i] = bytes.readInt16BE(start + 2 * i) * bscale + bzero;
  else if (bitpix === -32) for (let i = 0; i < n; i++) data[i] = bytes.readFloatBE(start + 4 * i) * bscale + bzero;
  else if (bitpix === 32) for (let i = 0; i < n; i++) data[i] = bytes.readInt32BE(start + 4 * i) * bscale + bzero;
  else if (bitpix === 8) for (let i = 0; i < n; i++) data[i] = bytes[start + i]! * bscale + bzero;
  else throw new Error(`unsupported BITPIX ${bitpix}`);
  return { w, h, data };
}

/** k-th smallest value (quickselect, modifies the array). */
function select(a: Float32Array, k: number): number {
  let lo = 0;
  let hi = a.length - 1;
  while (lo < hi) {
    const pivot = a[(lo + hi) >> 1]!;
    let i = lo;
    let j = hi;
    while (i <= j) {
      while (a[i]! < pivot) i++;
      while (a[j]! > pivot) j--;
      if (i <= j) {
        const t = a[i]!;
        a[i] = a[j]!;
        a[j] = t;
        i++;
        j--;
      }
    }
    if (k <= j) hi = j;
    else if (k >= i) lo = i;
    else return a[k]!;
  }
  return a[k]!;
}

const median = (a: Float32Array) => select(a, a.length >> 1);

function regionMedian(p: Float32Array, pw: number, x0: number, y0: number, w: number, h: number): number {
  const v = new Float32Array(w * h);
  for (let y = 0; y < h; y++) v.set(p.subarray((y0 + y) * pw + x0, (y0 + y) * pw + x0 + w), y * w);
  return median(v);
}

export function measurePixels(img: { w: number; h: number; data: Float32Array }, bayer: string, starSigma = 10) {
  const b = bayer.trim().toUpperCase();
  const [ox, oy] = b === "GBRG" || b === "GRBG" ? [0, 0] : [1, 0];
  const pw = Math.floor((img.w - ox) / 2);
  const ph = Math.floor((img.h - oy) / 2);
  const p = new Float32Array(pw * ph);
  for (let y = 0; y < ph; y++) for (let x = 0; x < pw; x++) p[y * pw + x] = img.data[(2 * y + oy) * img.w + 2 * x + ox]!;

  const cw = Math.max(8, Math.floor(pw / 10));
  const ch = Math.max(8, Math.floor(ph / 10));
  const corners = [
    regionMedian(p, pw, 0, 0, cw, ch),
    regionMedian(p, pw, pw - cw, 0, cw, ch),
    regionMedian(p, pw, 0, ph - ch, cw, ch),
    regionMedian(p, pw, pw - cw, ph - ch, cw, ch),
  ];
  const sorted = [...corners].sort((a, b) => a - b);
  const sky = (sorted[1]! + sorted[2]!) / 2;

  // smoothed background from 32 px blocks, bilinear interpolation
  const block = 32;
  const gw = Math.ceil(pw / block);
  const gh = Math.ceil(ph / block);
  const grid = new Float32Array(gw * gh);
  for (let gy = 0; gy < gh; gy++)
    for (let gx = 0; gx < gw; gx++) {
      const x0 = gx * block;
      const y0 = gy * block;
      grid[gy * gw + gx] = regionMedian(p, pw, x0, y0, Math.min(block, pw - x0), Math.min(block, ph - y0));
    }
  const res = new Float32Array(pw * ph);
  const half = block / 2;
  for (let y = 0; y < ph; y++) {
    const fy = Math.min(gh - 1, Math.max(0, (y - half) / block));
    const y0 = Math.floor(fy);
    const y1 = Math.min(y0 + 1, gh - 1);
    const ty = fy - y0;
    for (let x = 0; x < pw; x++) {
      const fx = Math.min(gw - 1, Math.max(0, (x - half) / block));
      const x0 = Math.floor(fx);
      const x1 = Math.min(x0 + 1, gw - 1);
      const tx = fx - x0;
      const a = grid[y0 * gw + x0]! * (1 - tx) + grid[y0 * gw + x1]! * tx;
      const c = grid[y1 * gw + x0]! * (1 - tx) + grid[y1 * gw + x1]! * tx;
      res[y * pw + x] = p[y * pw + x]! - (a * (1 - ty) + c * ty);
    }
  }
  const tmp = res.slice();
  const med = median(tmp);
  for (let i = 0; i < tmp.length; i++) tmp[i] = Math.abs(res[i]! - med);
  const mad = median(tmp);

  let sigma = 1.4826 * Math.max(mad, 0.5);
  let center = med;
  for (let it = 0; it < 3; it++) {
    let n = 0;
    let s1 = 0;
    let s2 = 0;
    for (let i = 0; i < res.length; i++) {
      const d = res[i]! - center;
      if (Math.abs(d) < 3 * sigma) {
        n++;
        s1 += d;
        s2 += d * d;
      }
    }
    if (n < 10) break;
    const mean = s1 / n;
    center += mean;
    sigma = Math.sqrt(Math.max(0, s2 / n - mean * mean)) / 0.9866;
  }

  const threshold = center + starSigma * sigma;
  const neighbourThreshold = center + 3 * sigma;
  const R = 2;
  const stars: { x: number; y: number; peak: number; flux: number }[] = [];
  for (let y = R + 4; y < ph - (R + 4); y++)
    for (let x = R + 4; x < pw - (R + 4); x++) {
      const v = res[y * pw + x]!;
      if (v <= threshold) continue;
      let isMax = true;
      for (let dy = -R; dy <= R && isMax; dy++)
        for (let dx = -R; dx <= R; dx++) {
          if (dx === 0 && dy === 0) continue;
          const u = res[(y + dy) * pw + x + dx]!;
          if (u > v || (u === v && (dy < 0 || (dy === 0 && dx < 0)))) {
            isMax = false;
            break;
          }
        }
      if (!isMax) continue;
      // a star covers several pixels, a hot pixel only one
      let lit = 0;
      for (let dy = -1; dy <= 1; dy++)
        for (let dx = -1; dx <= 1; dx++) if ((dx || dy) && res[(y + dy) * pw + x + dx]! > neighbourThreshold) lit++;
      if (lit < 4) continue;
      let flux = 0;
      for (let dy = -R; dy <= R; dy++) for (let dx = -R; dx <= R; dx++) flux += res[(y + dy) * pw + x + dx]!;
      stars.push({ x, y, peak: v, flux });
    }
  stars.sort((a, b) => b.flux - a.flux);

  // shape of the unsaturated bright stars (second moments)
  let maxPx = -Infinity;
  for (let i = 0; i < p.length; i++) if (p[i]! > maxPx) maxPx = p[i]!;
  const saturation = 0.95 * maxPx;
  const shapes: [number, number][] = [];
  for (const s of stars) {
    if (shapes.length >= SHAPE_STARS) break;
    if (s.peak <= center + SHAPE_MIN_SIGMA * sigma) continue;
    const shape = starShape(p, res, pw, ph, s, saturation);
    if (shape) shapes.push(shape);
  }
  return {
    skyAdu: sky,
    cornersAdu: corners,
    noiseMad: 0.6745 * sigma,
    stars: stars.length,
    fwhmPx: 2 * medianOf(shapes.map((s) => s[0])),
    elongation: medianOf(shapes.map((s) => s[1])),
    shapeStars: shapes.length,
    starPositions: stars.slice(0, POSITION_STARS).flatMap((s) => [2 * s.x + ox, 2 * s.y + oy]),
  };
}

const POSITION_STARS = 40;
const SHAPE_STARS = 200;
const SHAPE_MIN_SIGMA = 20;
const FIT_RADIUS = 4;

function medianOf(v: number[]): number {
  if (!v.length) return NaN;
  const s = [...v].sort((a, b) => a - b);
  const n = s.length;
  return n % 2 ? s[(n - 1) / 2]! : (s[n / 2 - 1]! + s[n / 2]!) / 2;
}

export async function measureFramesFallback(paths: string[], options: MeasureOptions): Promise<FrameMeasure[]> {
  const out: FrameMeasure[] = [];
  for (const path of paths) {
    try {
      const img = readFits(await readFile(path));
      out.push({ path, width: img.w, height: img.h, ...measurePixels(img, options.bayer, options.starSigma ?? 10) });
    } catch (e) {
      out.push({ path, error: e instanceof Error ? e.message : String(e), width: 0, height: 0, skyAdu: NaN, cornersAdu: [], noiseMad: NaN, stars: 0, fwhmPx: NaN, elongation: NaN, shapeStars: 0, starPositions: [] });
    }
  }
  return out;
}

type Params = [number, number, number, number, number, number, number];

function solve7(a: number[][], b: number[]): number[] | null {
  for (let col = 0; col < 7; col++) {
    let pivot = col;
    for (let i = col + 1; i < 7; i++) if (Math.abs(a[i]![col]!) > Math.abs(a[pivot]![col]!)) pivot = i;
    if (Math.abs(a[pivot]![col]!) < 1e-12) return null;
    [a[col], a[pivot]] = [a[pivot]!, a[col]!];
    [b[col], b[pivot]] = [b[pivot]!, b[col]!];
    for (let row = col + 1; row < 7; row++) {
      const f = a[row]![col]! / a[col]![col]!;
      for (let k = col; k < 7; k++) a[row]![k]! -= f * a[col]![k]!;
      b[row]! -= f * b[col]!;
    }
  }
  const x = new Array<number>(7).fill(0);
  for (let row = 6; row >= 0; row--) {
    let v = b[row]!;
    for (let k = row + 1; k < 7; k++) v -= a[row]![k]! * x[k]!;
    x[row] = v / a[row]![row]!;
  }
  return x;
}

/** Same elliptical Gaussian fit (Levenberg–Marquardt) as the Rust module. */
function starShape(p: Float32Array, res: Float32Array, pw: number, ph: number, s: { x: number; y: number }, saturation: number): [number, number] | null {
  const r = FIT_RADIUS;
  if (s.x < r + 1 || s.y < r + 1 || s.x + r + 1 >= pw || s.y + r + 1 >= ph) return null;
  const px: [number, number, number][] = [];
  for (let y = s.y - r; y <= s.y + r; y++)
    for (let x = s.x - r; x <= s.x + r; x++) {
      if (p[y * pw + x]! >= saturation) return null;
      px.push([x - s.x, y - s.y, res[y * pw + x]!]);
    }
  const peak = Math.max(...px.map((v) => v[2]));
  let q: Params = [peak, 0, 0, 1, 0, 1, 0];
  const evalAt = (q: Params, dx: number, dy: number): [number, number[]] => {
    const ux = dx - q[1], uy = dy - q[2];
    const e = Math.exp(-0.5 * (q[3] * ux * ux + 2 * q[4] * ux * uy + q[5] * uy * uy));
    const g = q[0] * e;
    return [g + q[6], [e, g * (q[3] * ux + q[4] * uy), g * (q[4] * ux + q[5] * uy), -0.5 * g * ux * ux, -g * ux * uy, -0.5 * g * uy * uy, 1]];
  };
  const cost = (q: Params) => px.reduce((sum, [dx, dy, v]) => sum + (evalAt(q, dx, dy)[0] - v) ** 2, 0);
  let lambda = 1e-3;
  let current = cost(q);
  for (let it = 0; it < 50; it++) {
    const jtj = Array.from({ length: 7 }, () => new Array<number>(7).fill(0));
    const jtr = new Array<number>(7).fill(0);
    for (const [dx, dy, v] of px) {
      const [f, j] = evalAt(q, dx, dy);
      const rr = v - f;
      for (let i = 0; i < 7; i++) {
        jtr[i]! += j[i]! * rr;
        for (let k = 0; k < 7; k++) jtj[i]![k]! += j[i]! * j[k]!;
      }
    }
    let improved = false;
    for (let t = 0; t < 10; t++) {
      const a = jtj.map((row, i) => row.map((v, k) => (i === k ? v * (1 + lambda) : v)));
      const step = solve7(a, [...jtr]);
      if (!step) break;
      const next = q.map((v, i) => v + step[i]!) as Params;
      const c = cost(next);
      if (Number.isFinite(c) && c < current) {
        const gain = (current - c) / Math.max(current, 1e-12);
        q = next;
        current = c;
        lambda = Math.max(lambda / 3, 1e-9);
        improved = true;
        if (gain < 1e-6) return shapeOf(q);
        break;
      }
      lambda *= 4;
    }
    if (!improved) break;
  }
  return shapeOf(q);
}

function shapeOf(q: Params): [number, number] | null {
  const [amp, cx, cy, a, b, c] = q;
  const det = a * c - b * b;
  if (amp <= 0 || det <= 0 || a <= 0 || Math.abs(cx) > 1.5 || Math.abs(cy) > 1.5) return null;
  const sxx = c / det, syy = a / det, sxy = -b / det;
  const halfTrace = (sxx + syy) / 2;
  const d = Math.sqrt(((sxx - syy) / 2) ** 2 + sxy * sxy);
  const minor = halfTrace - d;
  if (minor <= 0) return null;
  const sa = Math.sqrt(halfTrace + d), sb = Math.sqrt(minor);
  return [2.3548 * Math.sqrt(sa * sb), 1 - sb / sa];
}
